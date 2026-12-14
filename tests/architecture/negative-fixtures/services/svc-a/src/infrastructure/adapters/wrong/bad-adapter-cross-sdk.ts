// Intentional negative fixture: adapter crossing ACL boundaries by importing other provider SDKs
import { betterAuth } from 'better-auth';
import { GoogleGenAI } from '@google/genai';
import { S3Client } from '@aws-sdk/client-s3';
import sharp from 'sharp';

export const badCrossSdk = { betterAuth, GoogleGenAI, S3Client, sharp };
