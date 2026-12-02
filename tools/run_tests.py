"""Runs every browser test and fails if any does. Usage: npm run build && npm test   (needs: pip install playwright pillow)"""
import subprocess, sys, pathlib
here = pathlib.Path(__file__).resolve().parent
tests = ['test_hero.py', 'test_intro.py', 'test_editor.py', 'test_modes.py', 'test_responsive.py', 'test_a11y.py']
failed = [t for t in tests if subprocess.call([sys.executable, str(here / t)]) != 0]
print('\nFAILED: ' + ', '.join(failed) if failed else '\nall test files passed'); sys.exit(1 if failed else 0)
