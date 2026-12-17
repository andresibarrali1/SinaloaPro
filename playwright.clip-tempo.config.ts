import {defineConfig} from '@playwright/test';
import base from './playwright.voice-preset.config';
export default defineConfig({...base,testMatch:['clip-tempo.spec.ts','group-stretch.spec.ts','preview-speed.spec.ts']});
