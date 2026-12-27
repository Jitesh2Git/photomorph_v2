import Link from "next/link";
import { Button } from "@/components/ui/button";

const ImageNotFound = () => {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-4 py-12">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">Image not found</h1>
      <p className="text-muted-foreground">It may have been deleted, or the address is wrong.</p>
      <Button asChild variant="outline">
        <Link href="/library">Go to your library</Link>
      </Button>
    </div>
  );
};

export default ImageNotFound;
