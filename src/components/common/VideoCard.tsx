import { getRelativeDate, getThumbnailUrl, formatDuration } from "../../lib/youtube";
import type { Video } from "../../types";
import { usePlayer } from "../../hooks/usePlayer";

interface VideoCardProps {
    video: Video;
    onClick?: () => void;
}

export default function VideoCard({ video, onClick }: VideoCardProps) {
    const { deletingVideoIds, queue, addToQueue } = usePlayer();
    const isDeleting = deletingVideoIds.includes(video.id);
    const isQueued = queue.some((v) => v.id === video.id);

    return (
        <div
            role="button"
            tabIndex={isDeleting ? -1 : 0}
            onClick={isDeleting ? undefined : onClick}
            onKeyDown={(e) => {
                if (!isDeleting && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onClick?.();
                }
            }}
            aria-disabled={isDeleting}
            className={`
                group
                cursor-pointer
                overflow-hidden
                rounded-md
                border
                border-charcoal-600
                bg-charcoal-900
                text-left
                shadow-card
                transition-all
                duration-300
                ${isDeleting
                    ? "opacity-40 pointer-events-none select-none"
                    : "hover:-translate-y-0.5 hover:border-charcoal-500 hover:shadow-card-hover active:translate-y-0 active:scale-[0.98]"
                }
            `}
        >
            <div className="relative overflow-hidden">
                <img
                    src={video.thumbnail_url || getThumbnailUrl(video.youtube_id, "hq")}
                    alt={video.title}
                    loading="lazy"
                    onError={(e) => {
                        e.currentTarget.src = getThumbnailUrl(video.youtube_id, "sd");
                    }}
                    className="
                        aspect-video
                        w-full
                        object-cover
                        transition-transform
                        duration-500
                        group-hover:scale-[1.03]
                    "
                />

                {video.duration && (
                    <div className="absolute bottom-2 right-2 rounded bg-charcoal-950/80 px-1.5 py-0.5 text-[11px] text-ash-50 backdrop-blur-sm">
                        {formatDuration(video.duration)}
                    </div>
                )}
            </div>

            <div className="space-y-2 p-3">
                <h3 className="line-clamp-2 text-sm text-ash-50">
                    {video.title}
                </h3>

                <div className="flex items-center justify-between gap-2 text-xs text-ash-300">
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <span className="truncate">{video.channel_name}</span>

                        {video.upload_date && (
                            <>
                                <span>·</span>
                                <span className="flex-shrink-0">{getRelativeDate(video.upload_date)}</span>
                            </>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            addToQueue(video);
                        }}
                        title={isQueued ? "In queue" : "Add to queue"}
                        aria-label={isQueued ? "In queue" : "Add to queue"}
                        className={`flex-shrink-0 p-0.5 transition-colors ${
                            isQueued
                                ? "text-ember-400"
                                : "text-ash-400 hover:text-ash-100"
                        }`}
                    >
                        {isQueued ? (
                            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M20 6 9 17l-5-5" />
                            </svg>
                        ) : (
                            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M16 12H3" />
                                <path d="M16 6H3" />
                                <path d="M10 18H3" />
                                <path d="M19 15v6" />
                                <path d="M22 18h-6" />
                            </svg>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}