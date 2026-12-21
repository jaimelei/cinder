import { getEmbedUrl, getRelativeDate, getThumbnailUrl } from "../../lib/youtube";
import { usePlayer } from "../../hooks/usePlayer";
import { useEffect, useRef, useState } from "react";
import { deleteVideo } from "../../lib/api";
import { deletePandoraVideo } from "../../lib/pandora-api";
import { PANDORA_GROUPS } from "../../constants/pandora";
import type { CSSProperties } from "react";

const MINI_W = 320;
const MINI_H = Math.round(MINI_W * 9 / 16); // 180
const MINI_LEFT = 24;
const MINI_BOTTOM = 24;

const OPEN_CLOSE_MS = 260;

export default function VideoPlayer() {
    const {
        currentVideo,
        isOpen,
        isMinimized,
        collectionSlug,
        collectionId,
        queue,
        autoPlayNext,
        minimize,
        restore,
        close,
        startDeletingVideo,
        stopDeletingVideo,
        removeFromQueue,
        playFromQueue,
        playNextInQueue,
        setAutoPlayNext,
    } = usePlayer();
    const isPandoraVideo = !collectionId && PANDORA_GROUPS.some((g) => g.slug === collectionSlug);
    const iframeWrapRef = useRef<HTMLDivElement>(null);
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const prevMinimized = useRef(isMinimized);
    const prevVideoId = useRef(currentVideo?.id);
    const pendingRectRef = useRef<DOMRect | null>(null);

    const [shouldRender, setShouldRender] = useState(false);
    const [animateIn, setAnimateIn] = useState(false);

    const [displayVideo, setDisplayVideo] = useState(currentVideo);

    useEffect(() => {
        if (currentVideo) setDisplayVideo(currentVideo);
    }, [currentVideo]);

    useEffect(() => {
        function handleMessage(e: MessageEvent) {
            if (typeof e.data !== "string") return;
            try {
                const data = JSON.parse(e.data) as {
                    event?: string;
                    info?: number | { playerState?: number };
                };
                const ended =
                    (data.event === "infoDelivery" &&
                        typeof data.info === "object" &&
                        data.info?.playerState === 0) ||
                    (data.event === "onStateChange" && data.info === 0);

                if (ended && autoPlayNext && queue.length > 0) {
                    playNextInQueue();
                }
            } catch {
                // Ignore non-JSON messages
            }
        }

        window.addEventListener("message", handleMessage);
        return () => window.removeEventListener("message", handleMessage);
    }, [autoPlayNext, queue.length, playNextInQueue]);

    useEffect(() => {
        if (isOpen) {
            setShouldRender(true);
            let raf2 = 0;
            const raf1 = requestAnimationFrame(() => {
                raf2 = requestAnimationFrame(() => setAnimateIn(true));
            });
            return () => {
                cancelAnimationFrame(raf1);
                cancelAnimationFrame(raf2);
            };
        }

        setAnimateIn(false);
        const timeout = setTimeout(() => setShouldRender(false), OPEN_CLOSE_MS);
        return () => clearTimeout(timeout);
    }, [isOpen]);

    // FLIP animation between full ↔ mini — only when the SAME video is
    // restoring/minimizing. If a different video just took over the player
    // (e.g. a new video was clicked while one was already minimized), skip
    // the morph entirely and let it render straight into its target layout.
    //
    // The "before" rect MUST be captured synchronously at click time, before
    // minimize()/restore() run — by the time this effect fires, React has
    // already committed the new layout (the container's inline styles swap
    // instantly, no CSS transition), so reading getBoundingClientRect() here
    // would frequently just return the new position, silently no-oping the
    // animation. handleMinimizeClick/handleRestoreClick below populate
    // pendingRectRef with the real "before" rect.
    useEffect(() => {
        const minimizedChanged = prevMinimized.current !== isMinimized;
        const videoChanged = prevVideoId.current !== currentVideo?.id;

        prevMinimized.current = isMinimized;
        prevVideoId.current = currentVideo?.id;

        const first = pendingRectRef.current;
        pendingRectRef.current = null;

        if (!minimizedChanged || videoChanged || !first) return;

        const el = iframeWrapRef.current;
        if (!el) return;

        requestAnimationFrame(() => {
            const last = el.getBoundingClientRect();

            const dx = first.left - last.left;
            const dy = first.top - last.top;
            const scaleX = first.width / last.width;
            const scaleY = first.height / last.height;

            if (dx === 0 && dy === 0 && scaleX === 1 && scaleY === 1) {
                return;
            }

            el.style.transition = "none";
            el.style.transform = `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})`;
            el.style.transformOrigin = "top left";

            // Force reflow
            el.getBoundingClientRect();

            el.style.transition = "transform 400ms cubic-bezier(0.4, 0, 0.2, 1)";
            el.style.transform = "translate(0, 0) scale(1, 1)";

            const handleEnd = () => {
                el.style.transition = "";
                el.style.transform = "";
                el.style.transformOrigin = "";
                el.removeEventListener("transitionend", handleEnd);
            };
            el.addEventListener("transitionend", handleEnd, { once: true });
        });
    }, [isMinimized, currentVideo?.id]);

    function handleMinimizeClick() {
        if (iframeWrapRef.current) {
            pendingRectRef.current = iframeWrapRef.current.getBoundingClientRect();
        }
        minimize();
    }

    function handleRestoreClick() {
        if (iframeWrapRef.current) {
            pendingRectRef.current = iframeWrapRef.current.getBoundingClientRect();
        }
        restore();
    }

    async function handleDelete() {
        if (!currentVideo) return;
        if (!collectionId && !isPandoraVideo) return;

        const videoId = currentVideo.id;
        const targetColId = collectionId;

        // Mark as deleting immediately
        startDeletingVideo(videoId);

        // Advance to next queued video if available, otherwise close the player
        if (queue.length > 0) {
            playNextInQueue();
        } else {
            close();
        }

        // Perform deletion in the background
        const deletePromise = targetColId
            ? deleteVideo(videoId, targetColId).then(() => {
                  window.dispatchEvent(
                      new CustomEvent("video-deleted", {
                          detail: { videoId, collectionId: targetColId },
                      })
                  );
              })
            : deletePandoraVideo(videoId).then(() => {
                  window.dispatchEvent(
                      new CustomEvent("pandora-video-deleted", {
                          detail: { videoId },
                      })
                  );
              });

        deletePromise
            .catch((error) => {
                console.error("Failed to delete video in background:", error);
                alert(error instanceof Error ? error.message : "failed to delete video");
            })
            .finally(() => {
                stopDeletingVideo(videoId);
            });
    }

    if (!shouldRender || !displayVideo) return null;

    const showBackdrop = animateIn && !isMinimized;
    const hasQueue = queue.length > 0 && !isMinimized;

    const cardStyle: CSSProperties = {
        pointerEvents: animateIn ? "auto" : "none",
        transformOrigin: "center center",
        willChange: "transform, opacity",
        transition: `opacity ${OPEN_CLOSE_MS}ms cubic-bezier(0.4, 0, 0.2, 1), transform ${OPEN_CLOSE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`,
        opacity: animateIn ? 1 : 0,
        transform: animateIn ? "scale(1)" : "scale(0.9)",
    };

    return (
        <>
            {/* backdrop — visible only in full mode, once opened */}
            <div
                className={`fixed inset-0 z-[70] bg-charcoal-950/85 backdrop-blur-md transition-opacity duration-300 ${showBackdrop ? "opacity-100" : "opacity-0 pointer-events-none"
                    }`}
                onClick={handleMinimizeClick}
            />

            {/* Single persistent player container */}
            <div
                className="fixed z-[75]"
                style={
                    isMinimized
                        ? {
                            left: MINI_LEFT,
                            bottom: MINI_BOTTOM,
                            width: MINI_W,
                        }
                        : {
                            // Center horizontally and vertically using fixed positioning
                            top: "50%",
                            left: "50%",
                            transform: "translate(-50%, -50%)",
                            width: "100%",
                            maxWidth: hasQueue ? "68rem" : "56rem", // max-w-4xl or wider with queue
                            padding: "1.5rem",
                            pointerEvents: "none" as const,
                        }
                }
            >
                <div
                    style={cardStyle}
                    className={hasQueue ? "grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4 items-start" : undefined}
                >
                    <div className="min-w-0">
                    <div
                        ref={iframeWrapRef}
                        className={
                            isMinimized
                                ? "overflow-hidden rounded-t-xl"
                                : "w-full overflow-hidden rounded-t-xl border-x border-t border-charcoal-600"
                        }
                    >
                        <div
                            className="w-full"
                            style={
                                isMinimized
                                    ? { height: MINI_H }
                                    : { aspectRatio: "16 / 9" }
                            }
                        >
                            <iframe
                                ref={iframeRef}
                                src={getEmbedUrl(displayVideo.youtube_id)}
                                title={displayVideo.title}
                                allow="autoplay; encrypted-media; picture-in-picture"
                                allowFullScreen
                                onLoad={() => {
                                    iframeRef.current?.contentWindow?.postMessage(
                                        '{"event":"listening"}',
                                        "*"
                                    );
                                }}
                                className="h-full w-full"
                            />
                        </div>
                    </div>

                    {/* Controls bar — different for each mode */}
                    {isMinimized ? (
                        <div className="flex items-center justify-between rounded-b-xl border border-charcoal-600 bg-charcoal-900 px-3 py-2">
                            <button
                                onClick={handleRestoreClick}
                                className="truncate text-sm text-ash-100 hover:text-ash-50 text-left flex-1 transition-colors"
                            >
                                {displayVideo.title}
                            </button>
                            <button
                                onClick={(e) => { e.stopPropagation(); close(); }}
                                className="ml-3 flex-shrink-0 text-xs text-ash-300 hover:text-ash-100 transition-colors"
                            >
                                ✕
                            </button>
                        </div>
                    ) : (
                        <div className="rounded-b-xl border-x border-b border-charcoal-600 bg-charcoal-900 shadow-modal p-5 space-y-3">
                            <h2 className="font-serif text-xl text-ash-50 leading-snug">
                                {displayVideo.title}
                            </h2>
                            <div className="flex flex-wrap items-center gap-2 text-sm text-ash-300">
                                {displayVideo.channel_name && (
                                    <span>{displayVideo.channel_name}</span>
                                )}
                                {displayVideo.upload_date && (
                                    <>
                                        <span>·</span>
                                        <span>{getRelativeDate(displayVideo.upload_date)}</span>
                                    </>
                                )}
                            </div>
                            <div className="flex items-center justify-between pt-1 w-full">
                                <div className="flex gap-3">
                                    <button
                                        onClick={handleMinimizeClick}
                                        className="rounded-md border border-charcoal-600 px-4 py-2 text-sm text-ash-200 hover:bg-charcoal-800 transition-colors"
                                    >
                                        minimize
                                    </button>
                                    <button
                                        onClick={close}
                                        className="rounded-md border border-charcoal-600 px-4 py-2 text-sm text-ash-200 hover:bg-charcoal-800 transition-colors"
                                    >
                                        close
                                    </button>
                                </div>
                                {(collectionId || isPandoraVideo) && (
                                    <button
                                        onClick={handleDelete}
                                        className="rounded-md border border-red-950/50 bg-red-950/10 px-4 py-2 text-sm text-red-400 hover:bg-red-950/30 hover:border-red-900/50 transition-colors"
                                    >
                                        delete
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                    </div>

                    {hasQueue && (
                        <div className="rounded-xl border border-charcoal-600 bg-charcoal-900 shadow-modal p-4 flex flex-col gap-3 max-h-[70vh]">
                            <div className="flex items-center justify-between gap-2 pb-2 border-b border-charcoal-700">
                                <span className="text-xs font-medium text-ash-100">
                                    queue ({queue.length})
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setAutoPlayNext(!autoPlayNext)}
                                    className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                                        autoPlayNext
                                            ? "border-ember-500/70 bg-ember-500/15 text-ember-300"
                                            : "border-charcoal-600 text-ash-400 hover:text-ash-200"
                                    }`}
                                >
                                    auto-play {autoPlayNext ? "on" : "off"}
                                </button>
                            </div>

                            <div className="space-y-2 overflow-y-auto pr-1">
                                {queue.map((item) => (
                                    <div
                                        key={item.id}
                                        className="group flex items-center gap-2.5 rounded-md border border-charcoal-700 bg-charcoal-950/50 p-1.5 hover:border-charcoal-500 transition-colors"
                                    >
                                        <button
                                            type="button"
                                            onClick={() => playFromQueue(item)}
                                            className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                                        >
                                            <img
                                                src={item.thumbnail_url || getThumbnailUrl(item.youtube_id, "mq")}
                                                alt={item.title}
                                                className="h-11 w-20 flex-shrink-0 rounded object-cover"
                                            />
                                            <div className="min-w-0 flex-1">
                                                <p className="line-clamp-2 text-xs text-ash-100 group-hover:text-ash-50">
                                                    {item.title}
                                                </p>
                                                <p className="truncate text-[11px] text-ash-400 mt-0.5">
                                                    {item.channel_name}
                                                </p>
                                            </div>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => removeFromQueue(item.id)}
                                            title="Remove from queue"
                                            className="flex-shrink-0 px-1.5 py-1 text-xs text-ash-400 hover:text-ash-100 transition-colors"
                                        >
                                            ✕
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}