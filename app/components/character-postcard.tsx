"use client";

import Image from "next/image";
import { useRef, useState, type KeyboardEvent } from "react";
import { favoriteChannels } from "@/content/site";
import { sitePath } from "@/lib/site-path";
import { AlbumScene, sceneDescriptions } from "./album-scene";
import styles from "./page-masthead.module.css";

type CharacterId = (typeof favoriteChannels)[number]["id"];

export function CharacterPostcard({
  featuredCharacter,
  variant = "scene",
}: {
  featuredCharacter: CharacterId;
  variant?: "scene" | "bookmarks";
}) {
  const [selected, setSelected] = useState<CharacterId>(featuredCharacter);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = favoriteChannels.length - 1;
    let next: number;
    switch (event.key) {
      case "ArrowRight":
        next = index === last ? 0 : index + 1;
        break;
      case "ArrowLeft":
        next = index === 0 ? last : index - 1;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    setSelected(favoriteChannels[next].id);
    buttons.current[next]?.focus();
  }

  return (
    <div
      className={styles.panels}
      data-variant={variant}
      role="group"
      aria-label="角色明信片"
    >
      {favoriteChannels.map((character, index) => (
        <button
          key={character.id}
          type="button"
          className={styles.portrait}
          data-character={character.id}
          aria-label={`查看${character.name}的角色明信片`}
          aria-pressed={selected === character.id}
          aria-description={
            variant === "scene" ? sceneDescriptions[character.id] : undefined
          }
          ref={(button) => {
            buttons.current[index] = button;
          }}
          onKeyDown={(event) => move(event, index)}
          onClick={() => setSelected(character.id)}
        >
          {variant === "scene" ? (
            <AlbumScene
              character={character.id}
              sizes="(max-width: 760px) 72vw, (max-width: 1400px) 40vw, 500px"
            />
          ) : (
            <Image
              src={sitePath(character.image)}
              alt=""
              width={1024}
              height={1536}
              sizes="(max-width: 760px) 55vw, 300px"
              draggable={false}
            />
          )}
          <span>{character.name}</span>
        </button>
      ))}
    </div>
  );
}
