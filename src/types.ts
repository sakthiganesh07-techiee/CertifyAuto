export interface Participant {
  name: string;
  status: 'pending' | 'generating' | 'completed' | 'failed';
  error?: string;
}

export interface TemplateConfig {
  imageUrl: string;
  nameX: number;
  nameY: number;
  fontSize: number;
  fontColor: string;
  fontFamily: string;
}
