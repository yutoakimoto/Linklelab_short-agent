export enum AppStep {
  API_KEY = 'API_KEY',
  SCRIPT = 'SCRIPT',
  CHARACTER = 'CHARACTER',
  VIDEO = 'VIDEO'
}

export interface VisualPrompt {
  en: string; // The specific action for the scene (e.g. "running fast")
  ja: string; // Japanese translation
}

export interface ScriptData {
  title: string;
  topic: string;
  hook: string;
  body: string;
  callToAction: string;
  estimatedDuration: number;
  visualPrompts: VisualPrompt[];
  // New fields for consistency
  characterVisualDescription: string; // "A cute robot with glowing blue eyes..."
  settingVisualDescription: string; // "A cyberpunk city street at night..."
  trendingReferences: { title: string; url: string }[];
}

export interface CharacterData {
  id: string;
  name: string;
  description: string; // User input description
  visualDetails: string; // AI refined visual description (English) for Veo
  imageUrl: string;
  imageBase64?: string;
  createdAt: number;
}

export interface VideoGenerationState {
  status: 'idle' | 'generating' | 'completed' | 'failed';
  videoUrl?: string;
  error?: string;
}

export interface GroundingSource {
  web?: {
    uri: string;
    title: string;
  };
}