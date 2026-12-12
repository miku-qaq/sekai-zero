import styles from "./cartridge-draw.module.css";

function Dice() {
  return (
    <svg
      width="23"
      height="23"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="currentColor"
    >
      <rect
        x="2.5"
        y="2.5"
        width="19"
        height="19"
        rx="5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx="7.7" cy="7.7" r="1.65" />
      <circle cx="12" cy="12" r="1.65" />
      <circle cx="16.3" cy="16.3" r="1.65" />
      <circle cx="7.7" cy="16.3" r="1.65" />
      <circle cx="16.3" cy="7.7" r="1.65" />
    </svg>
  );
}

export function CartridgeDraw({
  spinning,
  disabled,
  onClick,
}: {
  spinning: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={styles.trigger}
      type="button"
      disabled={disabled}
      onClick={onClick}
    >
      <Dice />
      {spinning ? "直接揭晓" : "随机抽卡"}
    </button>
  );
}
