"use server";

import prisma from "@/lib/db";
import { completedTargets } from "@/lib/workoutStatus";
import { revalidatePath } from "next/cache";
import crypto from "crypto";
import { cookies } from "next/headers";
import { put, del, copy } from "@vercel/blob";
import { sanitizeHtml } from "@/lib/sanitize";

// --- AUTHENTICATION ACTIONS ---

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return salt + ":" + derivedKey.toString('hex');
}

function verifyPassword(password: string, hash: string): boolean {
  const [salt, key] = hash.split(":");
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return key === derivedKey.toString('hex');
}

// A transient MongoDB read timeout can otherwise block sign-in or opening
// a page after the database has been idle. Never replay session writes.
async function readAccount<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2010" && /I\/O error: timed out/i.test(error.message)) {
      return read();
    }
    throw error;
  }
}

export async function getCurrentUser() {
  const token = (await cookies()).get('session_token')?.value;
  if (!token) return null;

  const session = await readAccount(() => prisma.session.findUnique({
    where: { token },
    include: { user: true }
  }));

  if (!session || session.expiresAt < new Date()) {
    return null;
  }
  return session.user;
}

export async function login(email: string, password: string) {
  try {
    const user = await readAccount(() => prisma.user.findUnique({ where: { email } }));
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return { success: false, error: "Invalid email or password" };
    }

    if (!user.isActive) {
      return { success: false, error: "Account is inactive. Please contact the administrator at mahmoudk63@gmail.com" };
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30); // 30 days

    await prisma.session.create({
      data: {
        userId: user.id,
        token,
        expiresAt
      }
    });

    (await cookies()).set('session_token', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', expires: expiresAt, path: '/' });
    
    return { success: true };
  } catch (error) {
    console.error("Login failed", error instanceof Error && "code" in error ? error.code : "unknown");
    return { success: false, error: "Couldn’t reach your account. Try signing in again." };
  }
}

export async function signup(email: string, password: string, name: string, gender: string, height: number, initialWeight: number) {
  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return { success: false, error: "Email already exists" };

    const user = await prisma.user.create({
      data: {
        email,
        name,
        gender,
        passwordHash: hashPassword(password),
        height,
      }
    });

    await prisma.weightLog.create({
      data: {
        userId: user.id,
        weight: initialWeight,
      }
    });

    // Create Default Profile with 7 days
    const defaultProfile = await prisma.routineProfile.create({
      data: {
        name: "Default Profile",
        isActive: true,
        userId: user.id,
        activatedAt: new Date()
      }
    });

    const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    for (let i = 0; i < 7; i++) {
      await prisma.routineDay.create({
        data: {
          userId: user.id,
          routineProfileId: defaultProfile.id,
          dayNumber: i + 1,
          dayName: days[i],
          description: i >= 5 ? "Rest Day" : "Workout Day",
          isRestDay: i >= 5,
          exerciseIds: []
        }
      });
    }

    return { success: true, message: "Account created successfully. Please wait for an administrator to activate your account." };
  } catch (error) {
    console.error("Signup error:", error);
    return { success: false, error: "An error occurred during signup" };
  }
}

export async function logout() {
  const token = (await cookies()).get('session_token')?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { token } });
  }
  (await cookies()).delete('session_token');
  return { success: true };
}


export async function logWeight(weight: number) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    await prisma.weightLog.create({
      data: {
        userId: user.id,
        weight,
        date: new Date()
      }
    });
    
    revalidatePath("/history");
    return { success: true };
  } catch (error) {
    console.error("Failed to log weight:", error);
    return { success: false, error: "Failed to log weight" };
  }
}

export async function getWeightHistory() {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const logs = await prisma.weightLog.findMany({
      where: { userId: user.id },
      orderBy: { date: 'asc' }
    });
    return { success: true, data: logs };
  } catch (error) {
    console.error("Failed to get weight history:", error);
    return { success: false, error: "Failed to fetch weight history" };
  }
}

export async function getCycleStartDate() {
  const user = await getCurrentUser();
  if (!user) return new Date(0);

  const marker = await prisma.workoutSession.findFirst({
    where: { dayName: "SYSTEM_CYCLE_MARKER", userId: user.id },
    orderBy: { date: 'desc' }
  });
  return marker ? marker.date : new Date(0);
}

export async function logSet(data: {
  exerciseId: string;
  exerciseName: string;
  dayName: string;
  setNumber: number;
  weight: number;
  reps: number;
  duration?: number;
  distance?: number;
}) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const startOfCycle = await getCycleStartDate();

    let session = await prisma.workoutSession.findFirst({
      where: {
        date: { gt: startOfCycle },
        dayName: data.dayName,
        userId: user.id,
      },
    });

    if (!session) {
      session = await prisma.workoutSession.create({
        data: {
          dayName: data.dayName,
          date: new Date(),
          userId: user.id,
        },
      });
    }

    let exerciseLog = await prisma.exerciseLog.findFirst({
      where: {
        workoutSessionId: session.id,
        exerciseName: data.exerciseName,
      },
    });

    if (!exerciseLog) {
      exerciseLog = await prisma.exerciseLog.create({
        data: {
          workoutSessionId: session.id,
          exerciseName: data.exerciseName,
        },
      });
    }

    const saved = await prisma.exerciseLog.update({
      where: { id: exerciseLog.id },
      data: {
        sets: {
          push: {
            setNumber: data.setNumber,
            weight: data.weight,
            reps: data.reps,
            duration: data.duration ?? null,
            distance: data.distance ?? null,
          },
        },
      },
    });

    // Save completion before this plan is replaced. A failed status refresh
    // must not prompt the athlete to submit an already saved set twice.
    if (session.status === "PENDING") {
      try {
        const day = await prisma.routineDay.findFirst({
          where: {
            userId: user.id, dayName: session.dayName, isRestDay: false,
            exerciseIds: { has: data.exerciseId },
            routineProfile: { is: { userId: user.id, isActive: true } }
          },
          select: { exercises: { where: { userId: user.id }, select: { id: true, name: true, sets: true } } }
        });
        const target = day?.exercises.find(ex => ex.id === data.exerciseId);
        if (day && target && saved.sets.length >= target.sets) {
          const logs = await prisma.exerciseLog.findMany({
            where: { workoutSessionId: session.id },
            select: { exerciseName: true, sets: true },
          });
          if (completedTargets(day.exercises, logs)) {
            await prisma.workoutSession.update({
              where: { id: session.id, userId: user.id }, data: { status: "COMPLETED" },
            });
          }
        }
      } catch {
        console.warn("Set saved. Could not refresh workout completion.");
      }
    }

    revalidatePath(`/exercise/${data.exerciseId}`);
    revalidatePath(`/`); // Revalidate dashboard to update completion statuses
    return { success: true };
  } catch (error) {
    console.error("Failed to log set:", error);
    return { success: false, error: "Failed to log set" };
  }
}

export async function getExerciseHistory(exerciseName: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    // Find all sessions for this user
    const userSessions = await prisma.workoutSession.findMany({
      where: { userId: user.id },
      select: { id: true }
    });
    const sessionIds = userSessions.map(s => s.id);

    const logs = await prisma.exerciseLog.findMany({
      where: { 
        exerciseName,
        workoutSessionId: { in: sessionIds }
      },
      orderBy: { date: 'asc' },
    });
    return { success: true, data: logs };
  } catch (error) {
    console.error("Failed to get history:", error);
    return { success: false, error: "Failed to fetch history" };
  }
}

export async function getTodaySession(dayName: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const startOfCycle = await getCycleStartDate();

    const session = await prisma.workoutSession.findFirst({
      where: {
        date: { gt: startOfCycle },
        dayName,
        userId: user.id,
      },
      include: {
        exercises: true,
      },
    });

    return { success: true, data: session };
  } catch (error) {
    console.error("Failed to get today session:", error);
    return { success: false, error: "Failed to get session" };
  }
}

export async function getAllCycleSessions() {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, data: [] };

    const startOfCycle = await getCycleStartDate();

    const sessions = await prisma.workoutSession.findMany({
      where: {
        date: { gt: startOfCycle },
        userId: user.id,
      },
      include: {
        exercises: true,
      },
    });

    return { success: true, data: sessions };
  } catch (error) {
    console.error("Failed to get all cycle sessions:", error);
    return { success: false, error: "Failed to get sessions" };
  }
}

export async function updateSessionStatus(dayName: string, status: "COMPLETED" | "SKIPPED") {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const startOfCycle = await getCycleStartDate();

    let session = await prisma.workoutSession.findFirst({
      where: {
        date: { gt: startOfCycle },
        dayName,
        userId: user.id,
      },
    });

    if (!session) {
      session = await prisma.workoutSession.create({
        data: {
          dayName,
          date: new Date(),
          userId: user.id,
        },
      });
    }

    // Workaround for locked Prisma Client in dev mode:
    // We use a virtual ExerciseLog to store the status since the schema change
    // wasn't generated into the running Node.js process.
    await prisma.exerciseLog.deleteMany({
      where: {
        workoutSessionId: session.id,
        exerciseName: { startsWith: "SYSTEM_STATUS_" },
      }
    });

    await prisma.exerciseLog.create({
      data: {
        workoutSessionId: session.id,
        exerciseName: "SYSTEM_STATUS_" + status,
      }
    });
    
    revalidatePath(`/`);
    return { success: true };
  } catch (error) {
    console.error("Failed to update session status:", error);
    return { success: false, error: "Failed to update session status" };
  }
}

export async function wipeAllProgress() {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    // Find all sessions for this user
    const sessions = await prisma.workoutSession.findMany({
      where: { userId: user.id }
    });

    const sessionIds = sessions.map(s => s.id);

    // Delete all exercise logs
    await prisma.exerciseLog.deleteMany({
      where: { workoutSessionId: { in: sessionIds } }
    });

    // Delete all sessions
    await prisma.workoutSession.deleteMany({
      where: { userId: user.id }
    });

    await prisma.trainingReview.deleteMany({ where: { userId: user.id } });
    revalidatePath("/history/report");

    // Reset the cycle marker
    await prisma.workoutSession.create({
      data: {
        dayName: "SYSTEM_CYCLE_MARKER",
        date: new Date(),
        userId: user.id,
      }
    });

    revalidatePath("/");
    revalidatePath("/history");
    return { success: true };
  } catch (error) {
    console.error("Failed to wipe all progress:", error);
    return { success: false, error: "Failed to wipe progress" };
  }
}

export async function resetCycle() {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    // Creating a new SYSTEM_CYCLE_MARKER sets a new start date for the cycle.
    // All existing sessions will now be in the "past" (before this marker)
    // and the dashboard will be entirely idle.
    await prisma.workoutSession.create({
      data: {
        dayName: "SYSTEM_CYCLE_MARKER",
        date: new Date(),
        userId: user.id,
      }
    });
    
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    console.error("Failed to reset cycle:", error);
    return { success: false };
  }
}

// --- PROFILE ACTIONS ---

export async function getRoutineProfiles() {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    let profiles = await prisma.routineProfile.findMany({
      where: { userId: user.id },
      orderBy: { id: 'asc' },
      include: { routineDays: true }
    });

    if (profiles.length === 0) {
      // Auto-migrate existing loose days to "Default Profile"
      const defaultProfile = await prisma.routineProfile.create({
        data: {
          name: "Default Profile",
          isActive: true,
          userId: user.id,
          activatedAt: new Date()
        }
      });

      await prisma.routineDay.updateMany({
        where: { userId: user.id, routineProfileId: { isSet: false } },
        data: { routineProfileId: defaultProfile.id }
      });

      // Create "Test Profile"
      const testProfile = await prisma.routineProfile.create({
        data: {
          name: "Test Profile",
          isActive: false,
          userId: user.id
        }
      });
      
      const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
      for (let i = 0; i < 7; i++) {
        await prisma.routineDay.create({
          data: {
            userId: user.id,
            routineProfileId: testProfile.id,
            dayNumber: i + 1,
            dayName: days[i],
            description: i >= 5 ? "Rest Day" : "Test Workout Day",
            isRestDay: i >= 5,
            exerciseIds: []
          }
        });
      }

      profiles = await prisma.routineProfile.findMany({
        where: { userId: user.id },
        orderBy: { id: 'asc' },
        include: { routineDays: true }
      });
    }

    return { success: true, data: profiles };
  } catch (error) {
    console.error("Failed to get routine profiles:", error);
    return { success: false, error: "Failed to get routine profiles" };
  }
}

export async function createRoutineProfile(name: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const profile = await prisma.routineProfile.create({
      data: {
        name,
        isActive: false,
        userId: user.id
      }
    });

    const day = await prisma.routineDay.create({
      data: {
        userId: user.id,
        routineProfileId: profile.id,
        dayNumber: 1,
        dayName: "Day 1",
        description: "Workout Day",
        isRestDay: false,
        exerciseIds: []
      }
    });

    revalidatePath("/studio");
    return { success: true, data: profile };
  } catch (error) {
    console.error("Failed to create profile:", error);
    return { success: false, error: "Failed to create profile" };
  }
}

export async function activateRoutineProfile(id: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    await prisma.routineProfile.updateMany({
      where: { userId: user.id },
      data: { isActive: false }
    });

    await prisma.routineProfile.update({
      where: { id, userId: user.id },
      data: { isActive: true, activatedAt: new Date() }
    });

    // Reset cycle tracking
    await resetCycle();

    revalidatePath("/");
    revalidatePath("/days");
    return { success: true };
  } catch (error) {
    console.error("Failed to activate profile:", error);
    return { success: false, error: "Failed to activate profile" };
  }
}

export async function updateRoutineProfile(id: string, name: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const profile = await prisma.routineProfile.findUnique({ where: { id, userId: user.id } });
    if (!profile) return { success: false, error: "Not found" };
    if (profile.name === "Default Profile") return { success: false, error: "Cannot edit default profile" };

    await prisma.routineProfile.update({
      where: { id, userId: user.id },
      data: { name }
    });

    revalidatePath("/days");
    return { success: true };
  } catch (error) {
    console.error("Failed to update profile:", error);
    return { success: false, error: "Failed to update profile" };
  }
}

export async function deleteRoutineProfile(id: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const profile = await prisma.routineProfile.findUnique({ where: { id, userId: user.id } });
    if (!profile) return { success: false, error: "Not found" };
    if (profile.name === "Default Profile") return { success: false, error: "Cannot delete default profile" };

    // If active, activate default profile
    if (profile.isActive) {
      const defaultProfile = await prisma.routineProfile.findFirst({ where: { name: "Default Profile", userId: user.id } });
      if (defaultProfile) {
        await activateRoutineProfile(defaultProfile.id);
      }
    }

    await prisma.routineProfile.delete({ where: { id, userId: user.id } });

    revalidatePath("/days");
    return { success: true };
  } catch (error) {
    console.error("Failed to delete profile:", error);
    return { success: false, error: "Failed to delete profile" };
  }
}

// --- CONFIGURATION CRUD ACTIONS ---

export async function getAllRoutineDays(profileId?: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    let targetProfileId = profileId;
    if (!targetProfileId) {
      const activeProfile = await prisma.routineProfile.findFirst({
        where: { userId: user.id, isActive: true }
      });
      if (activeProfile) {
        targetProfileId = activeProfile.id;
      } else {
        await getRoutineProfiles(); // Trigger init
        const newlyActive = await prisma.routineProfile.findFirst({
          where: { userId: user.id, isActive: true }
        });
        if (newlyActive) targetProfileId = newlyActive.id;
      }
    }

    if (!targetProfileId) return { success: true, data: [] };

    const days = await prisma.routineDay.findMany({
      where: { userId: user.id, routineProfileId: targetProfileId },
      orderBy: { dayNumber: 'asc' },
      include: { exercises: true }
    });
    return { success: true, data: days };
  } catch (error) {
    console.error("Failed to get routine days:", error);
    return { success: false, error: "Failed to get routine days" };
  }
}

export async function getRoutineDay(dayNumber: number, profileId?: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    let targetProfileId = profileId;
    if (!targetProfileId) {
      const activeProfile = await prisma.routineProfile.findFirst({
        where: { userId: user.id, isActive: true }
      });
      targetProfileId = activeProfile?.id;
    }

    if (!targetProfileId) return { success: false, error: "No active profile" };

    const day = await prisma.routineDay.findFirst({
      where: { dayNumber, userId: user.id, routineProfileId: targetProfileId },
      include: { exercises: true }
    });
    return { success: true, data: day };
  } catch (error) {
    console.error("Failed to get routine day:", error);
    return { success: false, error: "Failed to get routine day" };
  }
}

export async function updateRoutineDay(id: string, data: { dayName: string, description: string, isRestDay: boolean, exerciseIds: string[] }) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    await prisma.routineDay.update({
      where: { id, userId: user.id },
      data: {
        dayName: data.dayName,
        // Rich text from the client is untrusted and gets copied into other
        // accounts through the marketplace, so it is scrubbed before storage.
        description: sanitizeHtml(data.description),
        isRestDay: data.isRestDay,
        exerciseIds: data.exerciseIds,
      }
    });
    revalidatePath("/");
    revalidatePath("/studio");
    return { success: true };
  } catch (error) {
    console.error("Failed to update routine day:", error);
    return { success: false, error: "Failed to update routine day" };
  }
}

export async function addRoutineDay(profileId: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const existingDays = await prisma.routineDay.findMany({
      where: { userId: user.id, routineProfileId: profileId },
      orderBy: { dayNumber: 'desc' }
    });

    if (existingDays.length >= 30) {
      return { success: false, error: "Maximum of 30 days allowed per routine." };
    }

    const nextDayNumber = existingDays.length > 0 ? existingDays[0].dayNumber + 1 : 1;

    await prisma.routineDay.create({
      data: {
        userId: user.id,
        routineProfileId: profileId,
        dayNumber: nextDayNumber,
        dayName: `Day ${nextDayNumber}`,
        description: "Workout Day",
        isRestDay: false,
        exerciseIds: []
      }
    });

    revalidatePath("/studio");
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    console.error("Failed to add routine day:", error);
    return { success: false, error: "Failed to add routine day" };
  }
}

export async function deleteRoutineDay(dayId: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const dayToDelete = await prisma.routineDay.findUnique({
      where: { id: dayId, userId: user.id }
    });

    if (!dayToDelete) return { success: false, error: "Not found" };

    const profileId = dayToDelete.routineProfileId;

    await prisma.routineDay.delete({
      where: { id: dayId }
    });

    // Re-index remaining days
    const remainingDays = await prisma.routineDay.findMany({
      where: { userId: user.id, routineProfileId: profileId },
      orderBy: { dayNumber: 'asc' }
    });

    for (let i = 0; i < remainingDays.length; i++) {
      if (remainingDays[i].dayNumber !== i + 1) {
        await prisma.routineDay.update({
          where: { id: remainingDays[i].id },
          data: { dayNumber: i + 1 }
        });
      }
    }

    revalidatePath("/studio");
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    console.error("Failed to delete routine day:", error);
    return { success: false, error: "Failed to delete routine day" };
  }
}

export async function moveRoutineDay(dayId: string, direction: "up" | "down") {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const day = await prisma.routineDay.findFirst({
      where: { id: dayId, userId: user.id }
    });
    if (!day) return { success: false, error: "Day not found" };

    const siblings = await prisma.routineDay.findMany({
      where: { userId: user.id, routineProfileId: day.routineProfileId },
      orderBy: { dayNumber: 'asc' }
    });

    const index = siblings.findIndex(d => d.id === dayId);
    const swapIndex = direction === "up" ? index - 1 : index + 1;
    if (index === -1 || swapIndex < 0 || swapIndex >= siblings.length) {
      return { success: false, error: "Cannot move further" };
    }

    // Sessions key on dayName, not dayNumber, so swapping positions leaves
    // logged history intact.
    const neighbour = siblings[swapIndex];
    await prisma.$transaction([
      prisma.routineDay.update({ where: { id: day.id }, data: { dayNumber: neighbour.dayNumber } }),
      prisma.routineDay.update({ where: { id: neighbour.id }, data: { dayNumber: day.dayNumber } }),
    ]);

    revalidatePath("/");
    revalidatePath("/studio");
    revalidatePath("/routines");
    return { success: true };
  } catch (error) {
    console.error("Failed to move routine day:", error);
    return { success: false, error: "Failed to move routine day" };
  }
}

export async function getAllExercises() {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const exercises = await prisma.exerciseConfig.findMany({
      where: { userId: user.id },
      orderBy: { name: 'asc' }
    });
    return { success: true, data: exercises };
  } catch (error) {
    console.error("Failed to get exercises:", error);
    return { success: false, error: "Failed to get exercises" };
  }
}

export type ExerciseInput = {
  name: string,
  type?: string,
  sets: number,
  reps: string,
  targetMuscle: string,
  rest: string,
  rpe?: string,
  targetWeight?: string,
  videoUrl?: string,
  refLinks?: { label: string, url: string }[],
  notes?: string,
  imageUrl?: string
};

export async function createExercise(data: ExerciseInput) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    await prisma.exerciseConfig.create({ data: { ...data, userId: user.id } });
    revalidatePath("/settings");
    return { success: true };
  } catch (error) {
    console.error("Failed to create exercise:", error);
    return { success: false, error: "Failed to create exercise" };
  }
}

export async function updateExercise(id: string, data: ExerciseInput) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const exercise = await prisma.exerciseConfig.findUnique({ where: { id, userId: user.id } });
    if (exercise?.imageUrl && data.imageUrl !== undefined && exercise.imageUrl !== data.imageUrl && exercise.imageUrl.includes('vercel-storage.com')) {
      try { await del(exercise.imageUrl); } catch (e) { console.error("Failed to delete old exercise image:", e); }
    }
    // Uploaded demo clips are blobs too — drop the old one when it's replaced or cleared.
    if (exercise?.videoUrl && data.videoUrl !== undefined && exercise.videoUrl !== data.videoUrl && exercise.videoUrl.includes('vercel-storage.com')) {
      try { await del(exercise.videoUrl); } catch (e) { console.error("Failed to delete old exercise video:", e); }
    }

    await prisma.exerciseConfig.update({ where: { id, userId: user.id }, data });
    revalidatePath("/");
    revalidatePath("/settings");
    return { success: true };
  } catch (error) {
    console.error("Failed to update exercise:", error);
    return { success: false, error: "Failed to update exercise" };
  }
}

export async function deleteExercise(id: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    // Note: Due to MongoDB's lack of true cascading on array relations without extra work,
    // we should ideally clean up references in routineDay, but Prisma handles array relations 
    // by storing ObjectIds. Let's manually pull the ID from routineDays.
    const exercise = await prisma.exerciseConfig.findUnique({ where: { id, userId: user.id } });
    if (exercise?.imageUrl && exercise.imageUrl.includes('vercel-storage.com')) {
      try { await del(exercise.imageUrl); } catch (e) { console.error("Failed to delete exercise image:", e); }
    }
    if (exercise?.videoUrl && exercise.videoUrl.includes('vercel-storage.com')) {
      try { await del(exercise.videoUrl); } catch (e) { console.error("Failed to delete exercise video:", e); }
    }
    if (exercise && exercise.routineDayIds.length > 0) {
      // Find days that have this exercise and remove it
      const days = await prisma.routineDay.findMany({ where: { id: { in: exercise.routineDayIds }, userId: user.id } });
      for (const day of days) {
        await prisma.routineDay.update({
          where: { id: day.id },
          data: {
            exerciseIds: day.exerciseIds.filter(eId => eId !== id)
          }
        });
      }
    }
    
    await prisma.exerciseConfig.delete({ where: { id, userId: user.id } });
    revalidatePath("/");
    revalidatePath("/settings");
    return { success: true };
  } catch (error) {
    console.error("Failed to delete exercise:", error);
    return { success: false, error: "Failed to delete exercise" };
  }
}

export async function getExerciseConfig(id: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const exercise = await prisma.exerciseConfig.findUnique({
      where: { id, userId: user.id },
    });
    return { success: true, data: exercise };
  } catch (error) {
    console.error("Failed to get exercise:", error);
    return { success: false, error: "Failed to get exercise" };
  }
}

export async function getCycleStats() {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const startOfCycle = await getCycleStartDate();

    const userSessions = await prisma.workoutSession.findMany({
      where: { userId: user.id, date: { gt: startOfCycle } },
      select: { id: true }
    });
    const sessionIds = userSessions.map(s => s.id);

    const logs = await prisma.exerciseLog.findMany({
      where: { 
        workoutSessionId: { in: sessionIds },
        exerciseName: { startsWith: "SYSTEM_STATUS_" }
      }
    });

    const completed = logs.filter(l => l.exerciseName === "SYSTEM_STATUS_COMPLETED").length;
    const skipped = logs.filter(l => l.exerciseName === "SYSTEM_STATUS_SKIPPED").length;

    return { success: true, data: { completed, skipped } };
  } catch (error) {
    console.error("Failed to get cycle stats:", error);
    return { success: false, error: "Failed to get stats" };
  }
}

export async function changePassword(oldPass: string, newPass: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    if (!verifyPassword(oldPass, user.passwordHash)) {
      return { success: false, error: "Incorrect old password" };
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(newPass) }
    });

    return { success: true };
  } catch (error) {
    console.error("Failed to change password:", error);
    return { success: false, error: "Failed to change password" };
  }
}

// --- IMAGE UPLOAD ACTIONS ---

export async function uploadImage(formData: FormData) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: 'Unauthorized' };

    const file = formData.get('file') as File | null;
    if (!file) return { success: false, error: 'No file provided' };

    if (file.size > 3 * 1024 * 1024) {
      return { success: false, error: 'File exceeds 3MB limit' };
    }

    const blob = await put(file.name, file, { 
      access: 'private',
      addRandomSuffix: true 
    });
    return { success: true, url: blob.url };
  } catch (error: any) {
    console.error('Failed to upload image:', error);
    return { success: false, error: error.message || 'Failed to upload image' };
  }
}

export async function updateProfilePicture(url: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: 'Unauthorized' };

    const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
    if (dbUser?.profilePicUrl && dbUser.profilePicUrl !== url && dbUser.profilePicUrl.includes('vercel-storage.com')) {
      try { 
        console.log("Attempting to delete old blob:", dbUser.profilePicUrl);
        await del(dbUser.profilePicUrl); 
        console.log("Successfully deleted old blob.");
      } catch (e) { 
        console.error("Failed to delete old profile picture:", e); 
      }
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { profilePicUrl: url }
    });

    revalidatePath('/settings');
    revalidatePath('/');
    return { success: true };
  } catch (error: any) {
    console.error('Failed to update profile picture:', error);
    return { success: false, error: error.message || 'Failed to update profile picture' };
  }
}

// --- HISTORY ACTIONS ---
export async function getWorkoutHistory(query: string = "", skip: number = 0, take: number = 15, profileDayNames: string[] = []) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const searchFilter = query ? {
      OR: [
        { dayName: { contains: query, mode: 'insensitive' as const } },
        { exercises: { some: { exerciseName: { contains: query, mode: 'insensitive' as const } } } }
      ]
    } : {};

    const dayFilter = profileDayNames.length > 0 ? {
      dayName: { in: profileDayNames }
    } : {};

    const sessions = await prisma.workoutSession.findMany({
      where: { 
        userId: user.id,
        dayName: { not: "SYSTEM_CYCLE_MARKER" },
        ...searchFilter,
        ...dayFilter
      },
      orderBy: { date: 'desc' },
      skip,
      take,
      include: { exercises: true }
    });

    const history = sessions.map(session => {
      const statusLog = session.exercises.find(e => e.exerciseName.startsWith("SYSTEM_STATUS_"));
      const status = statusLog ? statusLog.exerciseName.replace("SYSTEM_STATUS_", "") : session.status;
      const realExercises = session.exercises.filter(e => !e.exerciseName.startsWith("SYSTEM_STATUS_"));

      return {
        id: session.id,
        date: session.date,
        dayName: session.dayName,
        status,
        exercises: realExercises
      };
    });

    return { success: true, data: history };
  } catch (error) {
    console.error("Failed to get workout history:", error);
    return { success: false, error: "Failed to get workout history" };
  }
}
export async function publishToMarketplace(profileId: string, description: string, ownerName: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const profile = await prisma.routineProfile.findUnique({
      where: { id: profileId },
      include: {
        routineDays: {
          include: { exercises: true }
        }
      }
    });

    if (!profile || profile.userId !== user.id) {
      return { success: false, error: "Profile not found" };
    }

    const dataSnapshot = JSON.parse(JSON.stringify(profile));

    const existing = await prisma.marketplaceProfile.findFirst({
      where: {
        ownerId: user.id,
        name: profile.name
      }
    });

    let publishedId = existing?.id;

    if (existing) {
      await prisma.marketplaceProfile.update({
        where: { id: existing.id },
        data: {
          description,
          ownerName,
          ownerPicUrl: user.profilePicUrl,
          data: dataSnapshot,
          sourceProfileId: profile.id
        }
      });
    } else {
      const created = await prisma.marketplaceProfile.create({
        data: {
          ownerId: user.id,
          ownerName,
          ownerEmail: user.email,
          ownerPicUrl: user.profilePicUrl,
          name: profile.name,
          description,
          data: dataSnapshot,
          sourceProfileId: profile.id
        }
      });
      publishedId = created.id;
    }

    if (publishedId) {
      await prisma.routineProfile.update({
        where: { id: profile.id },
        data: { publishedMarketplaceId: publishedId }
      });
    }

    revalidatePath("/routines");
    return { success: true };
  } catch (error: any) {
    console.error("Publish error:", error);
    return { success: false, error: "Failed to publish profile: " + (error.message || String(error)) };
  }
}

export async function getMarketplaceProfiles() {
  try {
    const profiles = await prisma.marketplaceProfile.findMany({
      orderBy: { createdAt: 'desc' }
    });
    return { success: true, data: profiles };
  } catch (error) {
    console.error("Failed to get marketplace profiles:", error);
    return { success: false, error: "Failed to get profiles" };
  }
}

export async function copyMarketplaceProfile(marketplaceProfileId: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Unauthorized" };

    const marketProfile = await prisma.marketplaceProfile.findUnique({
      where: { id: marketplaceProfileId }
    });

    if (!marketProfile) return { success: false, error: "Not found" };

    const data: any = marketProfile.data;

    const newProfile = await prisma.routineProfile.create({
      data: {
        userId: user.id,
        name: `${data.name}`,
        isActive: false,
        sourceMarketplaceId: marketProfile.id,
        sourceMarketplaceUpdatedAt: marketProfile.updatedAt
      }
    });

    if (data.routineDays && Array.isArray(data.routineDays)) {
      for (const day of data.routineDays) {
        const createdExerciseIds: string[] = [];
        if (day.exercises && Array.isArray(day.exercises)) {
          for (const ex of day.exercises) {
            let copiedImageUrl = ex.imageUrl;
            
            // If the image is a vercel blob, we must create a true copy of it
            // otherwise when the original owner deletes their exercise, our image breaks (404)
            if (copiedImageUrl && copiedImageUrl.includes('vercel-storage.com')) {
              try {
                const extension = copiedImageUrl.split('.').pop() || 'jpg';
                const newPath = `exercises/${user.id}-${Date.now()}-${ex.name.replace(/[^a-zA-Z0-9]/g, '-')}.${extension}`;
                const newBlob = await copy(copiedImageUrl, newPath, { access: 'public' });
                copiedImageUrl = newBlob.url;
              } catch (e) {
                console.error("Failed to copy blob:", e);
                // Fallback to original URL if copy fails, though it may 404 later
              }
            }

            const newEx = await prisma.exerciseConfig.create({
              data: {
                userId: user.id,
                name: ex.name,
                type: ex.type ?? "WEIGHTS",
                sets: ex.sets,
                reps: ex.reps,
                targetMuscle: ex.targetMuscle,
                rest: ex.rest,
                rpe: ex.rpe,
                targetWeight: ex.targetWeight,
                videoUrl: ex.videoUrl,
                refLinks: ex.refLinks ?? [],
                notes: ex.notes,
                imageUrl: copiedImageUrl
              }
            });
            createdExerciseIds.push(newEx.id);
          }
        }

        await prisma.routineDay.create({
          data: {
            userId: user.id,
            routineProfileId: newProfile.id,
            dayNumber: day.dayNumber,
            dayName: day.dayName,
            description: sanitizeHtml(day.description ?? ""),
            isRestDay: day.isRestDay,
            exerciseIds: createdExerciseIds
          }
        });
      }
    }

    revalidatePath("/routines");
    return { success: true };
  } catch (error) {
    console.error("Copy error:", error);
    return { success: false, error: "Failed to copy profile" };
  }
}

export async function updateMarketplaceProfile(id: string, name: string, description: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: 'Unauthorized' };
    const profile = await prisma.marketplaceProfile.findUnique({ where: { id } });
    if (!profile || profile.ownerId !== user.id) return { success: false, error: 'Not found or unauthorized' };
    await prisma.marketplaceProfile.update({ where: { id }, data: { name, description } });
    revalidatePath('/routines');
    return { success: true };
  } catch (error) {
    console.error('Update error:', error);
    return { success: false, error: 'Failed to update' };
  }
}

export async function deleteMarketplaceProfile(id: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: 'Unauthorized' };
    const profile = await prisma.marketplaceProfile.findUnique({ where: { id } });
    if (!profile || profile.ownerId !== user.id) return { success: false, error: 'Not found or unauthorized' };
    await prisma.marketplaceProfile.delete({ where: { id } });
    
    // Unlink any local profiles that were pointing to this marketplace profile
    await prisma.routineProfile.updateMany({
      where: { publishedMarketplaceId: id },
      data: { publishedMarketplaceId: null }
    });
    
    revalidatePath('/routines');
    return { success: true };
  } catch (error) {
    console.error('Delete error:', error);
    return { success: false, error: 'Failed to delete' };
  }
}

export async function updateMarketplaceProfileLocalCopy(marketplaceProfileId: string, localProfileId: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: 'Unauthorized' };

    const marketProfile = await prisma.marketplaceProfile.findUnique({ where: { id: marketplaceProfileId } });
    if (!marketProfile) return { success: false, error: 'Marketplace profile not found' };

    const localProfile = await prisma.routineProfile.findUnique({ where: { id: localProfileId, userId: user.id } });
    if (!localProfile) return { success: false, error: 'Local profile not found' };

    // Delete all existing days and exercises for this profile
    const days = await prisma.routineDay.findMany({ where: { routineProfileId: localProfile.id } });
    for (const day of days) {
      if (day.exerciseIds.length > 0) {
        await prisma.exerciseConfig.deleteMany({ where: { id: { in: day.exerciseIds } } });
      }
    }
    await prisma.routineDay.deleteMany({ where: { routineProfileId: localProfile.id } });

    // Now insert the new ones from marketProfile
    const data: any = marketProfile.data;
    if (data.routineDays && Array.isArray(data.routineDays)) {
      for (const day of data.routineDays) {
        const createdExerciseIds: string[] = [];
        if (day.exercises && Array.isArray(day.exercises)) {
          for (const ex of day.exercises) {
            let copiedImageUrl = ex.imageUrl;
            if (copiedImageUrl && copiedImageUrl.includes('vercel-storage.com')) {
              try {
                const extension = copiedImageUrl.split('.').pop() || 'jpg';
                const newPath = `exercises/${user.id}-${Date.now()}-${ex.name.replace(/[^a-zA-Z0-9]/g, '-')}.${extension}`;
                const newBlob = await copy(copiedImageUrl, newPath, { access: 'public' });
                copiedImageUrl = newBlob.url;
              } catch (e) {
                console.error('Failed to copy blob:', e);
              }
            }
            const newEx = await prisma.exerciseConfig.create({
              data: {
                userId: user.id,
                name: ex.name,
                type: ex.type ?? "WEIGHTS",
                sets: ex.sets,
                reps: ex.reps,
                targetMuscle: ex.targetMuscle,
                rest: ex.rest,
                rpe: ex.rpe,
                targetWeight: ex.targetWeight,
                videoUrl: ex.videoUrl,
                refLinks: ex.refLinks ?? [],
                notes: ex.notes,
                imageUrl: copiedImageUrl
              }
            });
            createdExerciseIds.push(newEx.id);
          }
        }
        await prisma.routineDay.create({
          data: {
            userId: user.id,
            routineProfileId: localProfile.id,
            dayNumber: day.dayNumber,
            dayName: day.dayName,
            description: sanitizeHtml(day.description ?? ""),
            isRestDay: day.isRestDay,
            exerciseIds: createdExerciseIds
          }
        });
      }
    }

    // Update local profile timestamps
    await prisma.routineProfile.update({
      where: { id: localProfile.id },
      data: {
        sourceMarketplaceUpdatedAt: marketProfile.updatedAt
      }
    });

    revalidatePath('/routines');
    return { success: true };
  } catch (error: any) {
    console.error('Update local copy error:', error);
    return { success: false, error: 'Failed to update copy: ' + error.message };
  }
}

export async function updateProfile(name: string, gender: string) {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: 'Unauthorized' };
  try {
    await prisma.user.update({ where: { id: user.id }, data: { name, gender } });
    revalidatePath('/settings');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// --- ADMIN ACTIONS ---
const ADMIN_EMAIL = 'mahmoudk63@gmail.com';

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user || user.email !== ADMIN_EMAIL) return null;
  return user;
}

export async function getAdminData() {
  const admin = await requireAdmin();
  if (!admin) return { success: false, error: 'Unauthorized' };

  const users = await prisma.user.findMany({
    orderBy: { email: 'asc' },
    select: { id: true, email: true, name: true, isActive: true, gender: true, height: true, coachLink: {select: {coachId: true}} }
  });

  const marketplace = await prisma.marketplaceProfile.findMany({
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, ownerName: true, ownerEmail: true, description: true, createdAt: true }
  });

  return { success: true, data: { users, marketplace } };
}

export async function adminToggleUserStatus(userId: string) {
  const admin = await requireAdmin();
  if (!admin) return { success: false, error: 'Unauthorized' };

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { success: false, error: 'User not found' };
  if (user.email === ADMIN_EMAIL) return { success: false, error: 'Cannot modify admin account' };

  await prisma.user.update({ where: { id: userId }, data: { isActive: !user.isActive } });
  revalidatePath('/admin');
  return { success: true, newStatus: !user.isActive };
}

export async function adminDeleteUser(userId: string) {
  const admin = await requireAdmin();
  if (!admin) return { success: false, error: 'Unauthorized' };

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { success: false, error: 'User not found' };
  if (user.email === ADMIN_EMAIL) return { success: false, error: 'Cannot delete admin account' };

  // Clean up sessions
  await prisma.session.deleteMany({ where: { userId } });
  // Clean up workout data
  const sessions = await prisma.workoutSession.findMany({ where: { userId }, select: { id: true } });
  const sessionIds = sessions.map(s => s.id);
  if (sessionIds.length > 0) {
    await prisma.exerciseLog.deleteMany({ where: { workoutSessionId: { in: sessionIds } } });
    await prisma.workoutSession.deleteMany({ where: { userId } });
  }
  // Clean up routine data
  await prisma.exerciseConfig.deleteMany({ where: { userId } });
  const profiles = await prisma.routineProfile.findMany({ where: { userId }, select: { id: true } });
  for (const p of profiles) {
    await prisma.routineDay.deleteMany({ where: { routineProfileId: p.id } });
  }
  await prisma.routineProfile.deleteMany({ where: { userId } });
  await prisma.weightLog.deleteMany({ where: { userId } });
  // Delete marketplace profiles
  await prisma.marketplaceProfile.deleteMany({ where: { ownerId: userId } });
  // Delete user
  await prisma.user.delete({ where: { id: userId } });

  revalidatePath('/admin');
  return { success: true };
}

export async function adminDeleteMarketplaceItem(itemId: string) {
  const admin = await requireAdmin();
  if (!admin) return { success: false, error: 'Unauthorized' };

  await prisma.marketplaceProfile.delete({ where: { id: itemId } });
  revalidatePath('/admin');
  return { success: true };
}

