// @ts-expect-error intentional external SDK import outside infrastructure/adapters/
import { GoogleGenAI } from '@google/genai';
// @ts-expect-error intentional image library import outside infrastructure/adapters/
import sharp from 'sharp';

export const badGenAi = GoogleGenAI;
export const badSharp = sharp;
