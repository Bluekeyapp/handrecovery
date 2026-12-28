"use client";
import Link from "next/link";
import { btnClass, Empty } from "@/components/ui";

export default function NotFound() {
  return <Empty title="Cette page n'existe pas" action={<Link href="/" className={btnClass()}>Retour à l&apos;accueil</Link>} />;
}
