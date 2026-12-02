# jssg gaps hit by the Next.js 15 to 16 migration

None of its own on engine/2.1: the helpers only compose the two models, whose gaps are in their GAPS.md files. The test harness writes each step into a temp workflow, where Node can't resolve the workspace packages by bare name, so it imports both models by the absolute path `import.meta.resolve` gives.
