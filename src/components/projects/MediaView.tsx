import Image from "next/image";

import type { Media } from "@/data/showcase";

export default function MediaView({ media }: { media: Media }) {
  if (media.kind === "phone-shot") {
    return (
      <Image
        src={media.src}
        alt=""
        width={520}
        height={1000}
        sizes="420px"
        className="h-full w-auto scale-[1.18] object-contain drop-shadow-[0_30px_60px_rgba(0,0,0,0.35)]"
      />
    );
  }

  if (media.kind === "phone-video") {
    return (
      <div className="relative aspect-[9/19] h-[94%] overflow-hidden rounded-[2.6rem] border-[10px] border-neutral-900 bg-black shadow-[0_30px_60px_rgba(0,0,0,0.35)]">
        <span aria-hidden className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-neutral-900" />
        <video
          src={media.src}
          poster={media.poster}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-border bg-background shadow-[0_30px_60px_-20px_rgba(0,0,0,0.45)]">
      <div className="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-2.5">
        <span aria-hidden className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        </span>
        {media.url ? (
          <span className="mx-auto truncate rounded-full bg-background px-3 py-1 font-mono text-[11px] text-muted-foreground">
            {media.url}
          </span>
        ) : null}
      </div>
      <div className="relative aspect-[16/10] bg-muted">
        {media.video ? (
          <video
            src={media.src}
            poster={media.poster}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <Image src={media.src} alt="" fill sizes="640px" className="object-cover object-left-top" />
        )}
      </div>
    </div>
  );
}
