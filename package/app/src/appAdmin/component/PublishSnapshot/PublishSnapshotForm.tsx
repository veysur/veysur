import React from 'react'

import { LabelNotesEntityForm } from 'appAdmin/component/LabelNotesEntityForm'

type Props = {
  title: string
  onSubmit: (data: { label: string; notes: string }) => Promise<void>
  isLoading?: boolean
  error?: string | null
  initialData?: { label?: string | null; notes?: string | null }
}

export const PublishSnapshotForm: React.FC<Props> = (props) => (
  <LabelNotesEntityForm entityName="Snapshot" {...props} />
)
