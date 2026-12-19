#!/usr/bin/env node
import { main, nodeIo } from "./run.ts";

process.exitCode = main(process.argv.slice(2), nodeIo);
