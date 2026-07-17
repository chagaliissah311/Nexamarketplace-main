import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

const { getApprovedCreators } = vi.hoisted(() => ({
  getApprovedCreators: vi.fn(),
}));

vi.mock('next/image', () => ({
  default: ({ alt, ...props }) => {
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={alt} {...props} />;
  },
}));

vi.mock('next/link', () => ({
  default: ({ children, ...props }) => <a {...props}>{children}</a>,
}));

vi.mock('../services/creator.service', () => ({
  getApprovedCreators,
}));

import CreatorsPage from '../app/(public)/creators/page';

describe('CreatorsPage', () => {
  it('renders an empty state when creator data lookup fails', async () => {
    getApprovedCreators.mockRejectedValueOnce(new Error('database unavailable'));

    const page = await CreatorsPage();
    render(page);

    expect(screen.getByText(/No approved creators are available yet/i)).toBeInTheDocument();
  });
});
