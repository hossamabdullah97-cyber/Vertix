import { Redirect, useLocalSearchParams } from 'expo-router';

/** Where the cards were before they became the first page: links kept from then still lead to them. */
export default function Cards() {
  const { new: wanted } = useLocalSearchParams<{ new?: string }>();
  return <Redirect href={wanted ? '/?new=1' : '/'} />;
}
