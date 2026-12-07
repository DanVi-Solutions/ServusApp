import { Suspense } from "react";
import { SongsSkeleton } from "@/features/songs/components/SongsSkeleton";
import { SongsView } from "@/features/songs/components/SongsView";

export const instant = false;

export const metadata = {
  title: "Músicas",
};

export default function SongsPage() {
  return (
    <Suspense fallback={<SongsSkeleton />}>
      <SongsView />
    </Suspense>
  );
}
