export interface TimeSegment {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  englishTranslation: string;
}

export interface AudioProject {
  title: string;
  fileName: string;
  audioUrl: string;
  language: string;
  durationSec: number;
  phraseSegments: TimeSegment[];
  sentenceSegments: TimeSegment[];
}

export type SegmentGranularity = 'phrases' | 'sentences';
export type ExportFormat = 'timestamped' | 'srt' | 'vtt' | 'lrc' | 'plain';
