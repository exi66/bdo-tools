import { createLucideIcon } from 'lucide-react';

/** The icon of the Arena of Solare window in the game, traced from its interface art. */
export const SolareIcon = createLucideIcon('solare', [
  [
    'path',
    {
      d: 'M139 103 L139 128 L73 147 L73 287 L96 311 L79 327 L50 296 L50 129 Z',
      transform: 'translate(0.5427 -1.9296) scale(0.060302)',
      fill: 'currentColor',
      stroke: 'none',
      key: 'left',
    },
  ],
  [
    'path',
    {
      d: 'M139 103 L139 128 L73 147 L73 287 L96 311 L79 327 L50 296 L50 129 Z',
      transform: 'translate(0.5427 -1.9296) scale(0.060302) matrix(-1 0 0 1 380 0)',
      fill: 'currentColor',
      stroke: 'none',
      key: 'right',
    },
  ],
  [
    'path',
    {
      d: 'M190 42 L219 97 L219 321 L262 321 C272 321 280 330 280 341 C280 352 271 361 260 361 C250 361 242 354 240 345 L212 345 L212 394 C213 404 216 411 221 420 L159 420 C164 411 167 404 168 394 L168 345 L140 345 C138 354 130 361 120 361 C109 361 100 352 100 341 C100 330 108 321 118 321 L161 321 L161 97 Z M190 146 C187 200 183 260 180 318 L200 318 C197 260 193 200 190 146 Z',
      transform: 'translate(0.5427 -1.9296) scale(0.060302)',
      fill: 'currentColor',
      stroke: 'none',
      fillRule: 'evenodd',
      key: 'sword',
    },
  ],
]);
