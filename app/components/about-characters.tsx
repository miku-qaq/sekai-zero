"use client";

import Image from "next/image";
import { useState, useSyncExternalStore } from "react";
import { favoriteChannels } from "@/content/site";
import {
  clientChannelSnapshot,
  serverChannelSnapshot,
  setClientChannel,
  subscribeToChannel,
  type ChannelId,
} from "@/lib/character-channel";
import { sitePath } from "@/lib/site-path";
import { AlbumScene } from "./album-scene";
import { CharacterAlbum } from "./character-album";
import styles from "./about-characters.module.css";

export function AboutCharacters() {
  const [albumChannel, setAlbumChannel] = useState<ChannelId | null>(null);
  const selectedChannel = useSyncExternalStore(
    subscribeToChannel,
    clientChannelSnapshot,
    serverChannelSnapshot,
  );

  return (
    <>
      <div className={styles.gallery}>
        {favoriteChannels.map((character) => (
          <a
            key={character.id}
            data-portrait={character.id}
            className={styles.print}
            href={sitePath(character.image)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`打开${character.name}角色画册`}
            aria-haspopup="dialog"
            onClick={(event) => {
              if (
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey ||
                event.button !== 0 ||
                !("HTMLDialogElement" in window)
              )
                return;
              event.preventDefault();
              event.currentTarget.focus({ preventScroll: true });
              setAlbumChannel(character.id);
            }}
          >
            <span className={styles.art} data-scene-reveal>
              <Image
                src={sitePath(character.image)}
                alt={character.imageAlt}
                width={1024}
                height={1536}
                sizes="(max-width: 620px) 65vw, (max-width: 1200px) 32vw, 395px"
              />
            </span>
            <span className={styles.scene} aria-hidden="true">
              <AlbumScene
                character={character.id}
                sizes="(max-width: 620px) 80vw, 360px"
              />
            </span>
            <h3>{character.name}</h3>
          </a>
        ))}
      </div>
      {albumChannel ? (
        <CharacterAlbum
          initialChannel={albumChannel}
          selectedChannel={selectedChannel}
          onSelectTheme={setClientChannel}
          onClose={() => setAlbumChannel(null)}
        />
      ) : null}
    </>
  );
}
