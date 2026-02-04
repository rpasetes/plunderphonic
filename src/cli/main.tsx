#!/usr/bin/env bun
import React from 'react';
import { render } from 'ink';
import { App } from './App';

const { waitUntilExit } = render(<App />);

waitUntilExit().then(() => {
  process.exit(0);
});
