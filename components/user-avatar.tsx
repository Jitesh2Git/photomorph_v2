"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

type Props = { name: string; url: string | null; className?: string };

// The user's picture, or their initials when there's none or it doesn't load.
const UserAvatar = ({ name, url, className }: Props) => {
  return (
    <Avatar className={className}>
      {url && <AvatarImage src={url} alt="" />}
      <AvatarFallback>{initials(name)}</AvatarFallback>
    </Avatar>
  );
};

export default UserAvatar;
