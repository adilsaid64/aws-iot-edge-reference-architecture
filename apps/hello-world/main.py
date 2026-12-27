"""Logs a message every 10 seconds, so you can see which version is running."""

import sys
import time

import psutil

version = sys.argv[1]

while True:
    memory = psutil.virtual_memory().percent
    print(f"Hello from version {version}, memory {memory}% used")
    time.sleep(10)
