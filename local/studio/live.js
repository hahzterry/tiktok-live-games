import { TikTokLiveConnection } from 'tiktok-live-connector';
import { RoomConnection } from '../connector.mjs';
export { normalize } from '../connector.mjs';
export class Live extends RoomConnection {
  constructor(ingest, onResume) { super(TikTokLiveConnection, ingest, onResume); }
}
