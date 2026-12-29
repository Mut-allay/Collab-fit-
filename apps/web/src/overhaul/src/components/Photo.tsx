import backs from "@/assets/photos/backs.jpg";
import dust from "@/assets/photos/dust.jpg";
import finish from "@/assets/photos/finish.jpg";
import legs from "@/assets/photos/legs.jpg";
import lineup from "@/assets/photos/lineup.jpg";
import pack from "@/assets/photos/pack.jpg";
import road from "@/assets/photos/road.jpg";
import team from "@/assets/photos/team.jpg";

const PHOTOS = { backs, dust, finish, legs, lineup, pack, road, team };
export type PhotoName = keyof typeof PHOTOS;

type Props = {
  name: PhotoName;
  /** Which part stays in view, as a CSS object-position. */
  at?: string;
  /** Camera move: across, towards, or across the other way. */
  move?: "pan" | "in" | "back";
  className?: string;
};

/** Decorative photo that fills its (positioned) parent, warm and slowly moving. */
export default function Photo({ name, at = "50% 50%", move = "pan", className = "" }: Props) {
  return (
    <div aria-hidden className={`photo ${move === "pan" ? "" : `photo-${move}`} ${className}`}>
      <img src={PHOTOS[name]} alt="" style={{ objectPosition: at }} draggable={false} />
    </div>
  );
}
