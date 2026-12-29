import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { initialsOf } from "@/lib/leaderboardUi";
import BrandMark from "./BrandMark";
import ThemeToggle from "./ThemeToggle";

type Props = {
  /** Shows the logo when left out. */
  title?: string;
  /** Adds a back arrow to this page. */
  back?: string;
  /** White text on top of a photo, instead of a bar that sticks to the top. */
  overPhoto?: boolean;
  /** Extra buttons before the light/dark switch. */
  children?: ReactNode;
};

export const roundButton = "glass grid h-11 w-11 shrink-0 place-items-center rounded-full text-on-surface";

/** Top of every signed-in page: title, light/dark switch and your profile. */
export default function TopBar({ title, back, overPhoto = false, children }: Props) {
  const { currentUser, userProfile } = useAuth();
  const photo = userProfile?.photoURL ?? currentUser?.photoURL;
  return (
    <header
      className={
        overPhoto
          ? "relative z-20 text-white"
          : "sticky top-0 z-40 bg-background/80 text-on-surface backdrop-blur-xl"
      }
    >
      <div className="mx-auto flex h-20 max-w-3xl items-center gap-2.5 px-5">
        {back ? (
          <Link to={back} aria-label="Back" className={roundButton}>
            <ArrowLeft className="h-5 w-5" />
          </Link>
        ) : null}
        {title ? (
          <h1 className="min-w-0 truncate font-headline text-3xl">{title}</h1>
        ) : (
          <BrandMark className={overPhoto ? "text-white" : ""} />
        )}
        <div className="ml-auto flex items-center gap-2.5">
          {children}
          <ThemeToggle />
          <Link to="/profile" aria-label="Your profile" className={`${roundButton} overflow-hidden`}>
            {photo ? (
              <img src={photo} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <span className="text-sm font-extrabold">
                {initialsOf(userProfile?.displayName ?? currentUser?.displayName) || "Me"}
              </span>
            )}
          </Link>
        </div>
      </div>
    </header>
  );
}
