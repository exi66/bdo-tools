import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

/** A Discord user's picture, or the first letters of the name. */
export function UserAvatar({ name, image, size }: { name: string; image: string | null; size?: 'sm' | 'lg' }) {
  return (
    <Avatar size={size}>
      {image && <AvatarImage src={image} alt="" />}
      <AvatarFallback>{name.slice(0, 2).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}
