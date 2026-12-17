import { useEffect, useRef, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';

/** A number that counts up from 0 when it first shows (and eases to new values), in rounded digits. */
export function CountUp({ value, decimals = 0, suffix = '', style }: { value: number; decimals?: number; suffix?: string; style?: StyleProp<TextStyle> }) {
  const [shown, setShown] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    let frame = 0;
    const from = last.current;
    const start = Date.now();
    const DURATION = 900;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / DURATION);
      const eased = 1 - Math.pow(1 - t, 3);
      last.current = from + (value - from) * eased;
      setShown(last.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <Text style={[{ fontFamily: 'ui-rounded', fontVariant: ['tabular-nums'] }, style]}>{shown.toFixed(decimals)}{suffix}</Text>;
}
