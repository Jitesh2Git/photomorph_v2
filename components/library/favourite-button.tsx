"use client";

import { Heart } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { setFavouriteAction } from "@/app/library/organise-actions";
import { Button } from "@/components/ui/button";

type Props = { id: string; title: string; favourite: boolean };

const FavouriteButton = ({ id, title, favourite }: Props) => {
  // Changes at once; goes back by itself if the server refuses.
  const [shown, setShown] = useOptimistic(favourite);
  const [, startChange] = useTransition();

  const onClick = () =>
    startChange(async () => {
      setShown(!shown);
      await setFavouriteAction({ id, favourite: !shown }).catch(() => {});
    });

  return (
    <Button
      variant="secondary"
      size="icon-sm"
      onClick={onClick}
      aria-pressed={shown}
      aria-label={`Favourite ${title}`}
    >
      <Heart className={shown ? "fill-current" : ""} />
    </Button>
  );
};

export default FavouriteButton;
