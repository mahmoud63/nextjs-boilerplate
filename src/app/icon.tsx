import { ImageResponse } from "next/og";
import { Logo } from "@/components/ui/Logo";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        background: "#0e0f10",
      }}
    >
      <Logo size={Math.round(size.width * 0.78)} />
    </div>,
    size,
  );
}
