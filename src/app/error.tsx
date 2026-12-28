"use client";
import { Button, Empty } from "@/components/ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <Empty title="Un problème est survenu" action={<Button onClick={reset}>Réessayer</Button>}>
      Vos données sont toujours sur le téléphone.
    </Empty>
  );
}
