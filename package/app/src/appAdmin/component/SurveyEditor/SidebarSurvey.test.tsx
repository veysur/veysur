import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { SidebarSurvey } from './SidebarSurvey'

let isPublished = false

jest.mock('../SurveyEditorPublish/hook/usePublished', () => ({
  usePublished: () => ({ isPublished, hasUnpublishedChanges: false }),
}))

jest.mock('./hook/useSurveyEditorStore', () => ({
  useSurveyEditorStore: (selector: (state: object) => unknown) =>
    selector({ patchBuffer: undefined }),
}))

jest.mock('component/shadcn/sidebar', () => {
  const Pass = ({ children }: { children?: React.ReactNode }) => <>{children}</>
  return {
    Sidebar: Pass,
    SidebarContent: Pass,
    SidebarGroup: Pass,
    SidebarMenu: Pass,
    SidebarMenuItem: Pass,
    SidebarMenuButton: Pass,
    useSidebar: () => ({ isMobile: false, setOpenMobile: jest.fn() }),
  }
})

const renderSidebar = () =>
  render(
    <MemoryRouter initialEntries={['/survey/S1/edit']}>
      <Routes>
        <Route path="/survey/:surveyId/*" element={<SidebarSurvey />} />
      </Routes>
    </MemoryRouter>,
  )

describe('SidebarSurvey Share item', () => {
  it('explains why Share is disabled to keyboard and screen reader users', () => {
    isPublished = false
    renderSidebar()

    const share = screen.getByRole('link', {
      name: 'Share: Publish the survey to enable sharing',
    })
    expect(share).toHaveAttribute('aria-disabled', 'true')
    expect(share).toHaveAttribute('tabindex', '0')
    expect(share).not.toHaveAttribute('href')
  })

  it('links to the share page once published', () => {
    isPublished = true
    renderSidebar()

    expect(screen.getByRole('link', { name: 'Share' })).toHaveAttribute(
      'href',
      '/survey/S1/share',
    )
  })
})

describe('SidebarSurvey History item', () => {
  it('links to the version history page', () => {
    renderSidebar()

    expect(screen.getByRole('link', { name: 'History' })).toHaveAttribute(
      'href',
      '/survey/S1/history',
    )
  })
})
