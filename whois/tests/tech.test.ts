import { describe, expect, it } from 'vitest';
import { projects } from '@/lib/content';
import { TECH_CATEGORIES, techCategoriesOf, techCategoryOf } from '@/lib/tech';

describe('technology categories', () => {
  it('place every tag used on a project in a category', () => {
    const unmapped = [...new Set(projects.flatMap((project) => project.tech))].filter(
      (tag) => techCategoryOf(tag) === undefined,
    );
    expect(unmapped).toEqual([]);
  });

  it('never list a tag in two categories', () => {
    const tags = TECH_CATEGORIES.flatMap((category) => [...category.tags]);
    expect(new Set(tags).size).toBe(tags.length);
  });

  it('give each project with tags at least one category', () => {
    for (const project of projects.filter((p) => p.tech.length > 0)) {
      expect(techCategoriesOf(project.tech).length).toBeGreaterThan(0);
    }
  });

  it('return each category once, in the declared order', () => {
    expect(techCategoriesOf(['Oracle', 'Copilot Studio', 'Copilot Studio Studio', 'MCP'])).toEqual([
      'copilot-studio-agents',
      'database-performance',
    ]);
  });
});
