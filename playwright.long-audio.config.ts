import {defineConfig} from '@playwright/test';
import base from './playwright.voice-preset.config';
export default defineConfig({...base,testMatch:['long-timeline-audio.spec.ts','preview-speed.spec.ts']});
