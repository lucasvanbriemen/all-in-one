import {Glyph} from './glyph';
import {Path} from 'react-native-svg';
import React from 'react';

export function SpeakerIcon({size, color}) {
  return (
    <Glyph size={size}>
      <Path
        d="M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm5 2.5a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5zM12 10a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zm0 2.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"
        fill={color}
        fillRule="evenodd"
      />
    </Glyph>
  );
}
