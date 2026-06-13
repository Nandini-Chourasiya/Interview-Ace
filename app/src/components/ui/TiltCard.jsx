import { useTilt } from "@/hooks/useTilt";

export const TiltCard = ({ as: As = "div", max = 6, scale = 1.01, className, style, children, ...rest }) => {
  const ref = useTilt({ max, scale });
  return (
    <As ref={ref} className={className} style={style} {...rest}>
      {children}
    </As>
  );
};
