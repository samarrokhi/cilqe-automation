// @ts-expect-error intentional external SDK import outside infrastructure/adapters/
import { WebClient } from '@slack/web-api';

export const badClient = WebClient;
