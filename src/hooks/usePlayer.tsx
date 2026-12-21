import {
    createContext,
    useContext,
    useState,
    type ReactNode,
} from "react";
import type { Video } from "../types";

interface PlayerContextValue {
    currentVideo: Video | null;
    collectionSlug: string | null;
    collectionId: string | null;
    isMinimized: boolean;
    isOpen: boolean;
    deletingVideoIds: string[];
    queue: Video[];
    autoPlayNext: boolean;
    openVideo: (
        video: Video,
        collectionSlug?: string | null,
        collectionId?: string | null
    ) => void;
    addToQueue: (video: Video) => void;
    removeFromQueue: (videoId: string) => void;
    playFromQueue: (video: Video) => void;
    playNextInQueue: () => void;
    setAutoPlayNext: (value: boolean) => void;
    minimize: () => void;
    restore: () => void;
    close: () => void;
    startDeletingVideo: (videoId: string) => void;
    stopDeletingVideo: (videoId: string) => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(
    null
);

export function PlayerProvider({
    children,
}: {
    children: ReactNode;
}) {
    const [currentVideo, setCurrentVideo] =
        useState<Video | null>(null);

    const [collectionSlug, setCollectionSlug] =
        useState<string | null>(null);

    const [collectionId, setCollectionId] =
        useState<string | null>(null);

    const [isMinimized, setIsMinimized] =
        useState(false);

    const [deletingVideoIds, setDeletingVideoIds] =
        useState<string[]>([]);

    const [queue, setQueue] = useState<Video[]>([]);
    const [autoPlayNext, setAutoPlayNext] = useState(true);

    function startDeletingVideo(videoId: string) {
        setDeletingVideoIds((prev) => [...prev, videoId]);
    }

    function stopDeletingVideo(videoId: string) {
        setDeletingVideoIds((prev) => prev.filter((id) => id !== videoId));
    }

    function openVideo(
        video: Video,
        collectionSlug?: string | null,
        collectionId?: string | null
    ) {
        setCurrentVideo(video);
        setCollectionSlug(collectionSlug ?? null);
        setCollectionId(collectionId ?? null);
        setIsMinimized(false);
    }

    function addToQueue(video: Video) {
        if (!currentVideo) {
            openVideo(video);
            return;
        }
        if (currentVideo.id === video.id) return;
        setQueue((prev) =>
            prev.some((v) => v.id === video.id) ? prev : [...prev, video]
        );
    }

    function removeFromQueue(videoId: string) {
        setQueue((prev) => prev.filter((v) => v.id !== videoId));
    }

    function playFromQueue(video: Video) {
        setQueue((prev) => prev.filter((v) => v.id !== video.id));
        setCurrentVideo(video);
        setIsMinimized(false);
    }

    function playNextInQueue() {
        setQueue((prev) => {
            if (prev.length === 0) return prev;
            const [next, ...rest] = prev;
            setCurrentVideo(next);
            return rest;
        });
    }

    function minimize() {
        setIsMinimized(true);
    }

    function restore() {
        setIsMinimized(false);
    }

    function close() {
        setCurrentVideo(null);
        setCollectionSlug(null);
        setCollectionId(null);
        setQueue([]);
    }

    return (
        <PlayerContext.Provider
            value={{
                currentVideo,
                collectionSlug,
                collectionId,
                isMinimized,
                isOpen: currentVideo !== null,
                deletingVideoIds,
                queue,
                autoPlayNext,
                openVideo,
                addToQueue,
                removeFromQueue,
                playFromQueue,
                playNextInQueue,
                setAutoPlayNext,
                minimize,
                restore,
                close,
                startDeletingVideo,
                stopDeletingVideo,
            }}
        >
            {children}
        </PlayerContext.Provider>
    );
}

export function usePlayer() {
    const context = useContext(PlayerContext);

    if (!context) {
        throw new Error(
            "usePlayer must be used within PlayerProvider"
        );
    }

    return context;
}