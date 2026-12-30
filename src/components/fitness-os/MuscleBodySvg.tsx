"use client";

export function MuscleBodySvg({ muscleKey }: { muscleKey: string }) {
  const isBackView = ["back", "lower_back", "tricep", "hamstring", "glutes"].includes(muscleKey);
  const hl = "#e2e8f0";
  const dim = "#3f3f46";

  return (
    <svg viewBox="0 0 120 120" className="h-24 w-24 mx-auto select-none" aria-hidden="true">
      {/* Head */}
      <circle cx="60" cy="18" r="9" fill={dim} />
      {/* Neck */}
      <rect x="55" y="26" width="10" height="6" rx="2" fill={dim} />

      {!isBackView ? (
        <>
          {/* Front Shoulders */}
          <ellipse cx="36" cy="40" rx="8" ry="7" fill={muscleKey === "shoulders" ? hl : dim} />
          <ellipse cx="84" cy="40" rx="8" ry="7" fill={muscleKey === "shoulders" ? hl : dim} />
          {/* Chest */}
          <path
            d="M42 35 Q60 33 78 35 L76 52 Q60 55 44 52 Z"
            fill={muscleKey === "chest" ? hl : dim}
          />
          {/* Biceps */}
          <rect
            x="27"
            y="45"
            width="9"
            height="22"
            rx="4"
            fill={muscleKey === "bicep" ? hl : dim}
          />
          <rect
            x="84"
            y="45"
            width="9"
            height="22"
            rx="4"
            fill={muscleKey === "bicep" ? hl : dim}
          />
          {/* Forearms */}
          <rect x="25" y="69" width="8" height="18" rx="3" fill={dim} opacity="0.7" />
          <rect x="87" y="69" width="8" height="18" rx="3" fill={dim} opacity="0.7" />
          {/* Abs */}
          <rect
            x="48"
            y="54"
            width="24"
            height="26"
            rx="4"
            fill={muscleKey === "abs" ? hl : dim}
          />
          {/* Quads */}
          <rect
            x="43"
            y="83"
            width="14"
            height="30"
            rx="5"
            fill={muscleKey === "quads" ? hl : dim}
          />
          <rect
            x="63"
            y="83"
            width="14"
            height="30"
            rx="5"
            fill={muscleKey === "quads" ? hl : dim}
          />
        </>
      ) : (
        <>
          {/* Back Shoulders */}
          <ellipse cx="36" cy="40" rx="8" ry="7" fill={dim} />
          <ellipse cx="84" cy="40" rx="8" ry="7" fill={dim} />
          {/* Upper/Mid Back */}
          <path
            d="M41 34 L79 34 L73 58 L47 58 Z"
            fill={muscleKey === "back" ? hl : dim}
          />
          {/* Triceps */}
          <rect
            x="27"
            y="45"
            width="9"
            height="22"
            rx="4"
            fill={muscleKey === "tricep" ? hl : dim}
          />
          <rect
            x="84"
            y="45"
            width="9"
            height="22"
            rx="4"
            fill={muscleKey === "tricep" ? hl : dim}
          />
          {/* Lower Back */}
          <rect
            x="48"
            y="58"
            width="24"
            height="14"
            rx="3"
            fill={muscleKey === "lower_back" ? hl : dim}
          />
          {/* Glutes */}
          <rect
            x="43"
            y="73"
            width="16"
            height="14"
            rx="5"
            fill={muscleKey === "glutes" ? hl : dim}
          />
          <rect
            x="61"
            y="73"
            width="16"
            height="14"
            rx="5"
            fill={muscleKey === "glutes" ? hl : dim}
          />
          {/* Hamstrings */}
          <rect
            x="44"
            y="89"
            width="13"
            height="25"
            rx="5"
            fill={muscleKey === "hamstring" ? hl : dim}
          />
          <rect
            x="63"
            y="89"
            width="13"
            height="25"
            rx="5"
            fill={muscleKey === "hamstring" ? hl : dim}
          />
        </>
      )}
    </svg>
  );
}
