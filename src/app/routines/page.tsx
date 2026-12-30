import { getAllRoutineDays, getAllExercises, getRoutineProfiles, getMarketplaceProfiles, getCurrentUser } from "@/app/actions";
import RoutinesTabs from "./RoutinesTabs";

export default async function RoutinesPage({ searchParams }: { searchParams: Promise<{ profileId?: string; tab?: string }> }) {
  const { profileId, tab } = await searchParams;

  const profilesResult = await getRoutineProfiles();
  const profiles = profilesResult.success ? profilesResult.data || [] : [];
  
  const targetProfileId = profileId || profiles.find((p: any) => p.isActive)?.id || (profiles[0]?.id);

  const [daysResult, exercisesResult, marketplaceResult, user] = await Promise.all([
    getAllRoutineDays(targetProfileId), getAllExercises(), getMarketplaceProfiles(), getCurrentUser(),
  ]);
  const days = daysResult.success ? daysResult.data || [] : [];
  const exercises = exercisesResult.success ? exercisesResult.data || [] : [];
  const marketplaceProfiles = marketplaceResult.success ? marketplaceResult.data || [] : [];

  const publishedProfiles = user ? marketplaceProfiles.filter((p: any) => p.ownerId === user.id) : [];

  return (
    <div className="h-full">
      <RoutinesTabs 
        initialDays={days} 
        initialExercises={exercises} 
        profiles={profiles} 
        currentProfileId={targetProfileId} 
        publishedProfiles={publishedProfiles}
        initialTab={tab}
      />
    </div>
  );
}
