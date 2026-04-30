import { useEffect, useRef } from 'react';

export function useAudioQueue() {
  const audioQueueRef = useRef<string[]>([]);
  const isPlayingRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // Initialize audio element only on client side
    audioRef.current = new Audio();
    audioRef.current.onended = () => {
      isPlayingRef.current = false;
      playNextAudio();
    };
    audioRef.current.onerror = () => {
      isPlayingRef.current = false;
      playNextAudio();
    };

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
    };
  }, []);

  const playNextAudio = async () => {
    if (isPlayingRef.current || audioQueueRef.current.length === 0) return;
    isPlayingRef.current = true;
    
    const text = audioQueueRef.current.shift();
    if (!text) {
      isPlayingRef.current = false;
      return;
    }

    try {
      const url = `/api/tts?text=${encodeURIComponent(text)}`;
      if (audioRef.current) {
        audioRef.current.src = url;
        await audioRef.current.play();
      }
    } catch (err) {
      console.error('Audio playback error', err);
      isPlayingRef.current = false;
      playNextAudio();
    }
  };

  const queueAudio = (text: string) => {
    audioQueueRef.current.push(text);
    playNextAudio();
  };

  return { queueAudio };
}
