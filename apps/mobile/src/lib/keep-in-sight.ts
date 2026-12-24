import { useEffect, type RefObject } from 'react';
import { Keyboard, TextInput, type ScrollView } from 'react-native';

/** What is being written stays over the keyboard: the page moves up by as much as the keyboard covers of it, and what stands on the keyboard (`bar`, its height). */
export function useKeepInSight(scroll: RefObject<ScrollView | null>, at: RefObject<number>, bar = 0) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = Keyboard.addListener('keyboardDidShow', (e) => {
      clearTimeout(timer);
      // Once the page has been given its smaller room.
      timer = setTimeout(() => {
        const field = TextInput.State.currentlyFocusedInput();
        if (!field) return;
        field.measureInWindow((_x, y, _w, h) => {
          // A long text is followed at its top, not its foot.
          const under = y + Math.min(h, 120) + 28 + bar - e.endCoordinates.screenY;
          if (under > 0) scroll.current?.scrollTo({ y: (at.current ?? 0) + under, animated: true });
        });
      }, 80);
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [scroll, at, bar]);
}
