// ==============================================================================
// Common Platform Unified Homepage — ZodiacBee Celestial Read & Listen Explorer
// ==============================================================================

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BookOpen,
  Headphones,
  Maximize2,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Search,
  Volume2,
  Youtube,
  Info,
  BookMarked,
  ArrowRight,
} from 'lucide-react';
import { ReligionId } from '../types/religion';
import { RELIGIONS_REGISTRY, ALL_RELIGION_IDS } from '../config/religionsRegistry';
import { personalLibraryService } from '../services/personalLibraryService';
import type { ReadingPosition } from '../types/personalLibrary';
import { ReligionEmblem } from './ReligionEmblem';
import { INLINE_QUICK_READ_PASSAGES } from '../data/inlineQuickReadPassages';
import { SACRED_AUDIO_MASTER_CATALOGUE } from '../data/sacredAudioMasterCatalogue';
import type { SacredAudioRequirement } from '../types/sacredAudio';
import { resolveAudioUrl } from '../utils/audioUrlResolver';
import { audioCoordinator } from '../services/audioCoordinator';

interface PlatformHomepageProps {
  onSelectReligion: (religionId: ReligionId | 'sacred-audio') => void;
  onOpenSearch?: () => void;
  onOpenSpanishPilot?: () => void;
  onOpenStudio?: () => void;
  onOpenSacredAudio?: () => void;
  onOpenMyLibrary?: () => void;
  onResumeReading?: (pos: ReadingPosition) => void;
}

const SEVEN_TRADITIONS: ReligionId[] = [
  'islam',
  'hinduism',
  'buddhism',
  'sikhism',
  'jainism',
  'christianity',
  'judaism',
];

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PlatformHomepage: React.FC<PlatformHomepageProps> = ({
  onSelectReligion,
  onOpenSearch,
  onOpenSacredAudio,
  onOpenMyLibrary,
  onResumeReading,
}) => {
  const [globalLastRead, setGlobalLastRead] = useState<ReadingPosition | null>(() =>
    personalLibraryService.getGlobalLastRead()
  );

  // Selected religion in the center 7-religion selector
  const [selectedReligion, setSelectedReligion] = useState<ReligionId>(() =>
    globalLastRead?.religion && SEVEN_TRADITIONS.includes(globalLastRead.religion)
      ? globalLastRead.religion
      : 'islam'
  );

  // Inline READ state
  const passages = INLINE_QUICK_READ_PASSAGES[selectedReligion] || [];
  const [passageIdx, setPassageIdx] = useState(0);
  const activePassage = passages[passageIdx] || passages[0];

  // Inline LISTEN state from the verified 161-item playable master catalogue
  const religionTracks = useMemo(() => {
    const playable = SACRED_AUDIO_MASTER_CATALOGUE.filter(
      (item) => item.tradition === selectedReligion && item.isPlayable
    );
    // Prefer direct LOCAL_HTML5 tracks first, then accepted YOUTUBE_EMBED tracks
    return [...playable].sort((a, b) => {
      if (a.playbackProvider === b.playbackProvider) return 0;
      return a.playbackProvider === 'LOCAL_HTML5' ? -1 : 1;
    });
  }, [selectedReligion]);

  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const activeTrack: SacredAudioRequirement | undefined = useMemo(() => {
    if (selectedTrackId) {
      const found = religionTracks.find((t) => t.id === selectedTrackId);
      if (found) return found;
    }
    return religionTracks[0];
  }, [religionTracks, selectedTrackId]);

  const [isPlayingHtml5, setIsPlayingHtml5] = useState(false);
  const [isYouTubeExpanded, setIsYouTubeExpanded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const unsub = personalLibraryService.subscribe(() => {
      setGlobalLastRead(personalLibraryService.getGlobalLastRead());
    });
    return () => unsub();
  }, []);

  // Reset passage & audio state when switching religion
  const handleSelectReligion = (rel: ReligionId) => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlayingHtml5(false);
    setIsYouTubeExpanded(false);
    setCurrentTime(0);
    setDuration(0);
    setAudioError(null);
    setSelectedReligion(rel);
    setPassageIdx(0);
    setSelectedTrackId(null);
  };

  // Register inline audio stop handler with global audioCoordinator
  useEffect(() => {
    audioCoordinator.register('sacred', () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlayingHtml5(false);
    });
  }, []);

  // Handle selecting a track in LISTEN
  const handleSelectTrack = (track: SacredAudioRequirement) => {
    setAudioError(null);
    setSelectedTrackId(track.id);
    if (track.playbackProvider === 'YOUTUBE_EMBED') {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlayingHtml5(false);
      setIsYouTubeExpanded(true);
    } else {
      setIsYouTubeExpanded(false);
      audioCoordinator.activate('sacred');
      setTimeout(() => {
        if (audioRef.current) {
          audioRef.current
            .play()
            .then(() => setIsPlayingHtml5(true))
            .catch(() => setAudioError('Unable to start audio playback.'));
        }
      }, 40);
    }
  };

  const togglePlayPause = () => {
    if (!activeTrack) return;
    if (activeTrack.playbackProvider === 'YOUTUBE_EMBED') {
      setIsYouTubeExpanded((prev) => !prev);
      return;
    }
    const el = audioRef.current;
    if (!el) return;
    if (isPlayingHtml5) {
      el.pause();
      setIsPlayingHtml5(false);
    } else {
      setAudioError(null);
      audioCoordinator.activate('sacred');
      el.play()
        .then(() => setIsPlayingHtml5(true))
        .catch(() => setAudioError('Unable to play this recording.'));
    }
  };

  const seekBy = (delta: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + delta));
  };

  const activeReligionMeta = RELIGIONS_REGISTRY[selectedReligion];
  const orderedReligions = SEVEN_TRADITIONS.filter((id) => ALL_RELIGION_IDS.includes(id));

  return (
    <div className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5 sm:space-y-6 animate-in fade-in-50 duration-200">
      {/* Compact Continue Reading + Universal Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {onOpenSearch && (
          <button
            id="homepage-hero-search-btn"
            data-testid="homepage-hero-search-btn"
            onClick={onOpenSearch}
            className="flex-1 flex items-center justify-between px-4 py-2.5 rounded-full bg-navy-900/90 border border-gold-500/30 hover:border-gold-400 text-slate-400 hover:text-slate-200 shadow-lg transition group cursor-pointer text-xs sm:text-sm"
          >
            <div className="flex items-center space-x-2.5 overflow-hidden">
              <Search className="w-4 h-4 text-gold-400 flex-shrink-0" />
              <span className="truncate">
                Search verses, chapters, or audio across 7 traditions...
              </span>
            </div>
            <kbd className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-mono rounded bg-slate-800 text-slate-400 border border-slate-700 flex-shrink-0">
              ⌘K
            </kbd>
          </button>
        )}

        {globalLastRead && (
          <div
            id="homepage-continue-reading-banner"
            className="flex items-center justify-between gap-3 px-4 py-2 rounded-full bg-navy-900/90 border border-gold-500/35 text-xs"
          >
            <div className="flex items-center space-x-2 min-w-0">
              <BookOpen className="w-3.5 h-3.5 text-gold-400 flex-shrink-0" />
              <span className="text-slate-300 truncate max-w-[190px] sm:max-w-[240px]">
                {globalLastRead.displayTitle} · {globalLastRead.displayLocation}
              </span>
            </div>
            <div className="flex items-center space-x-2 flex-shrink-0">
              <button
                onClick={() =>
                  onResumeReading
                    ? onResumeReading(globalLastRead)
                    : onSelectReligion(globalLastRead.religion)
                }
                className="px-3 py-1 rounded-full bg-gradient-to-r from-gold-500 to-gold-400 text-navy-950 font-bold text-[11px] hover:brightness-110 transition cursor-pointer"
              >
                Resume
              </button>
              {onOpenMyLibrary && (
                <button
                  onClick={onOpenMyLibrary}
                  title="My Library"
                  className="p-1.5 rounded-full bg-navy-950 border border-slate-700 text-gold-400 hover:border-gold-400 transition cursor-pointer"
                >
                  <BookMarked className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* CENTER: 7 RELIGIONS SELECTOR */}
      <section aria-label="Choose a tradition" className="space-y-3 text-center">
        <div className="font-serif text-[11px] sm:text-xs uppercase tracking-[0.16em] text-gold-400 font-semibold">
          Choose a Tradition to Read &amp; Listen
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 sm:gap-3 max-w-5xl mx-auto">
          {orderedReligions.map((id) => {
            const rel = RELIGIONS_REGISTRY[id];
            const isSelected = selectedReligion === id;
            return (
              <button
                key={id}
                id={`homepage-religion-tab-${id}`}
                onClick={() => handleSelectReligion(id)}
                className={`rounded-2xl px-2 py-3 sm:py-3.5 flex flex-col items-center justify-center gap-2 border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-gradient-to-b from-gold-500/20 to-navy-900 border-gold-400 shadow-[0_0_22px_rgba(212,175,55,0.24)]'
                    : 'bg-navy-900/85 border-gold-500/20 hover:border-gold-500/50 hover:bg-navy-900'
                }`}
              >
                <span
                  className={`w-10 h-10 rounded-full flex items-center justify-center border transition ${
                    isSelected
                      ? 'bg-gold-500/20 border-gold-400 text-gold-300 shadow-[0_0_12px_rgba(212,175,55,0.22)]'
                      : 'bg-navy-950 border-gold-500/35 text-gold-400'
                  }`}
                >
                  <ReligionEmblem religion={id} size={20} />
                </span>
                <span
                  className={`font-serif text-[11px] sm:text-xs font-bold tracking-wide truncate max-w-full ${
                    isSelected ? 'text-gold-300' : 'text-slate-200'
                  }`}
                >
                  {rel.name}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* BELOW: 2 SECTIONS — READ (Left) & LISTEN (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* SECTION 1: READ (Inline Scripture Reader + Open Bigger Reader) */}
        <section
          id="homepage-read-section"
          className="lg:col-span-7 rounded-3xl bg-gradient-to-b from-navy-900/95 to-navy-950 border border-gold-500/30 p-5 sm:p-6 shadow-2xl flex flex-col justify-between gap-4"
        >
          <div className="space-y-4">
            {/* Read Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-gold-500/20">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-navy-950 border border-gold-500/45 flex items-center justify-center text-gold-400">
                  <ReligionEmblem religion={selectedReligion} size={19} />
                </span>
                <div>
                  <h2 className="font-serif text-base sm:text-lg font-bold tracking-wider text-gold-300 uppercase">
                    Read · {activeReligionMeta.name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {activeReligionMeta.foundationalLanguage}
                  </p>
                </div>
              </div>

              <button
                id="homepage-open-bigger-reader-btn"
                onClick={() => onSelectReligion(selectedReligion)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gold-500/15 border border-gold-400/70 hover:bg-gold-500/25 text-gold-300 text-xs font-bold transition cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Open Bigger Reader</span>
              </button>
            </div>

            {/* Passage Selector Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {passages.map((p, idx) => (
                <button
                  key={p.id}
                  onClick={() => setPassageIdx(idx)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                    idx === passageIdx
                      ? 'bg-gold-500/20 border-gold-400 text-gold-300'
                      : 'bg-navy-950/80 border-slate-700 text-slate-300 hover:border-gold-500/40'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <button
                onClick={() => onSelectReligion(selectedReligion)}
                className="px-3 py-1.5 rounded-full text-xs font-semibold border border-slate-700 bg-navy-950/60 text-slate-400 hover:text-gold-300 hover:border-gold-500/40 transition cursor-pointer"
              >
                More Chapters ▾
              </button>
            </div>

            {/* Inline Readable Scripture Card */}
            {activePassage && (
              <div className="rounded-2xl bg-navy-950/85 border border-gold-500/20 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-gold-400">
                  <span className="uppercase tracking-wider">{activePassage.title}</span>
                  <span className="text-slate-400 font-normal">{activePassage.subtitle}</span>
                </div>

                <div className="space-y-4">
                  {activePassage.verses.map((v) => (
                    <div
                      key={v.num}
                      className="space-y-1.5 pb-3 last:pb-0 border-b last:border-b-0 border-gold-500/10"
                    >
                      {v.original && (
                        <p
                          dir={activePassage.direction === 'rtl' ? 'rtl' : 'ltr'}
                          className={`text-lg sm:text-xl leading-relaxed text-slate-100 font-serif ${
                            activePassage.direction === 'rtl' ? 'text-right' : 'text-left'
                          }`}
                        >
                          {v.original}
                        </p>
                      )}
                      <p className="text-xs sm:text-sm leading-relaxed text-slate-300">
                        <span className="font-bold text-gold-400 mr-1.5">{v.num}.</span>
                        {v.translation}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-400">
            <span>Source: {activePassage?.sourceAttribution}</span>
            <button
              onClick={() => onSelectReligion(selectedReligion)}
              className="inline-flex items-center gap-1 text-gold-400 hover:text-gold-300 font-semibold transition cursor-pointer"
            >
              <span>Full {activeReligionMeta.name} Reader</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* SECTION 2: LISTEN (Inline Player + Track List on this same page) */}
        <section
          id="homepage-listen-section"
          className="lg:col-span-5 rounded-3xl bg-gradient-to-b from-navy-900/95 to-navy-950 border border-gold-500/30 p-5 sm:p-6 shadow-2xl flex flex-col justify-between gap-4"
        >
          <div className="space-y-4">
            {/* Listen Header */}
            <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-gold-500/20">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-navy-950 border border-gold-500/45 flex items-center justify-center text-gold-400">
                  <Headphones className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-serif text-base sm:text-lg font-bold tracking-wider text-gold-300 uppercase">
                    Listen · {activeReligionMeta.name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {religionTracks.length} Free Playable Recordings
                  </p>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-gold-500/15 border border-gold-400/50 text-gold-300">
                Play Here
              </span>
            </div>

            {/* Hidden HTML5 Audio Element for LOCAL_HTML5 tracks */}
            {activeTrack?.playbackProvider === 'LOCAL_HTML5' &&
              activeTrack.physicalAsset?.filePath && (
                <audio
                  ref={audioRef}
                  src={resolveAudioUrl(activeTrack.physicalAsset.filePath)}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                  onEnded={() => setIsPlayingHtml5(false)}
                  onError={() => {
                    setIsPlayingHtml5(false);
                    setAudioError('Audio stream unavailable.');
                  }}
                />
              )}

            {/* Inline Active Player Card */}
            {activeTrack ? (
              <div className="rounded-2xl bg-navy-950/90 border border-gold-500/35 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-100 truncate">
                      {activeTrack.requirementTitle}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {activeTrack.rightsEvidence?.performerName || activeTrack.language} ·{' '}
                      {activeTrack.playbackProvider === 'LOCAL_HTML5'
                        ? 'Direct Audio (Offline Ready)'
                        : 'Video Recitation'}
                    </div>
                  </div>

                  <button
                    onClick={togglePlayPause}
                    aria-label={
                      activeTrack.playbackProvider === 'LOCAL_HTML5' && isPlayingHtml5
                        ? 'Pause'
                        : 'Play'
                    }
                    className="w-10 h-10 rounded-full bg-gradient-to-br from-gold-400 to-gold-500 text-navy-950 flex items-center justify-center shadow-[0_0_16px_rgba(212,175,55,0.3)] hover:brightness-110 transition flex-shrink-0 cursor-pointer"
                  >
                    {activeTrack.playbackProvider === 'LOCAL_HTML5' ? (
                      isPlayingHtml5 ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )
                    ) : isYouTubeExpanded ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>
                </div>

                {/* Progress & Controls for Direct Audio */}
                {activeTrack.playbackProvider === 'LOCAL_HTML5' && (
                  <div className="space-y-1.5">
                    <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-gold-400 to-gold-500 transition-all"
                        style={{
                          width: duration > 0 ? `${(currentTime / duration) * 100}%` : '0%',
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        {formatSeconds(currentTime)} / {formatSeconds(duration)}
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => seekBy(-15)}
                          className="inline-flex items-center gap-0.5 hover:text-gold-300 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> 15s
                        </button>
                        <button
                          onClick={() => seekBy(15)}
                          className="inline-flex items-center gap-0.5 hover:text-gold-300 cursor-pointer"
                        >
                          15s <RotateCw className="w-3 h-3" />
                        </button>
                        <span className="inline-flex items-center gap-1">
                          <Volume2 className="w-3 h-3 text-gold-400" />
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Inline Embedded YouTube Player when expanded */}
                {activeTrack.playbackProvider === 'YOUTUBE_EMBED' &&
                  isYouTubeExpanded &&
                  activeTrack.youtubeMetadata?.embedUrl && (
                    <div className="aspect-video w-full rounded-xl overflow-hidden border border-gold-500/30 bg-black">
                      <iframe
                        src={activeTrack.youtubeMetadata.embedUrl}
                        title={activeTrack.requirementTitle}
                        className="w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  )}

                {audioError && (
                  <p className="text-[11px] text-amber-400">{audioError}</p>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-navy-950/80 border border-slate-800 p-4 text-xs text-slate-400">
                No verified audio recordings available for {activeReligionMeta.name} yet.
              </div>
            )}

            {/* Playable Track List on the same page */}
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {religionTracks.slice(0, 12).map((track) => {
                const isActive = activeTrack?.id === track.id;
                return (
                  <button
                    key={track.id}
                    onClick={() => handleSelectTrack(track)}
                    className={`w-full text-left rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-3 transition cursor-pointer ${
                      isActive
                        ? 'bg-gold-500/12 border-gold-400/60'
                        : 'bg-navy-950/75 border-slate-800 hover:border-gold-500/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-100 truncate">
                        {track.requirementTitle}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate flex items-center gap-1.5 mt-0.5">
                        {track.playbackProvider === 'LOCAL_HTML5' ? (
                          <Headphones className="w-3 h-3 text-emerald-400 flex-shrink-0" />
                        ) : (
                          <Youtube className="w-3 h-3 text-gold-400 flex-shrink-0" />
                        )}
                        <span className="truncate">
                          {track.playbackProvider === 'LOCAL_HTML5'
                            ? 'Direct Audio · Offline Ready'
                            : 'Video Recitation'}
                        </span>
                      </div>
                    </div>
                    <span className="w-7 h-7 rounded-full bg-gradient-to-br from-gold-400 to-gold-500 text-navy-950 flex items-center justify-center flex-shrink-0">
                      <Play className="w-3 h-3 fill-current ml-0.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1 truncate max-w-[210px]">
              <Info className="w-3.5 h-3.5 text-gold-400 flex-shrink-0" />
              <span className="truncate">
                {activeTrack?.rightsEvidence?.performerName || 'Verified Free Source'}
              </span>
            </span>
            <button
              onClick={onOpenSacredAudio || (() => onSelectReligion('sacred-audio'))}
              className="inline-flex items-center gap-1 text-gold-400 hover:text-gold-300 font-semibold transition cursor-pointer"
            >
              <span>Full Audio Library (161)</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
