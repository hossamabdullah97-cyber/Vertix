import { Image } from 'react-native';
import { Avatar } from './ui';

/** A person's photo, or their initials. */
export function Face({ name, photo, size }: { name: string | null | undefined; photo?: string | null; size: number }) {
  return photo ? <Image source={{ uri: photo }} style={{ width: size, height: size, borderRadius: size / 2 }} accessibilityIgnoresInvertColors /> : <Avatar name={name} size={size} />;
}
