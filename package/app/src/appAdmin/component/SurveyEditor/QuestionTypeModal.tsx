import React, { useState } from 'react'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import {
  ATTRIBUTE_CHOICE_MIN_MAX,
  getMatrixTypeConfig,
  SurveyAttributes,
  SurveyEntity,
} from 'veysur-common'

import { cn } from 'common/cn'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from 'component/shadcn/dialog'
import { Button } from 'component/shadcn/button'
import { Label } from 'component/shadcn/label'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from 'component/shadcn/alert-dialog'

import {
  questionAttributesConfig,
  questionTypeOptions,
  questionCategories,
  QuestionTypeOptionConfig,
  QuestionCategoryConfig,
  QuestionAttributeOption,
} from '../SurveyAttribute/questionAttributeConfig'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (config: { type: string; attributes?: SurveyAttributes }) => void
  initialType?: string
  entity?: SurveyEntity
}

type QuestionTypeCardProps = {
  config: QuestionTypeOptionConfig
  isSelected: boolean
  isCurrent: boolean
  onSelect: () => void
}

const QuestionTypeCard: React.FC<QuestionTypeCardProps> = ({
  config,
  isSelected,
  isCurrent,
  onSelect,
}) => {
  const Icon = config.icon
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'relative flex flex-col items-center gap-2 p-4 rounded-lg border-2 transition-all',
        'hover:border-primary/50 hover:shadow-md',
        isSelected ? 'border-primary bg-primary/5 shadow-md' : 'border-border',
      )}
    >
      <Icon
        className={cn(
          'h-8 w-8',
          isSelected ? 'text-primary' : 'text-muted-foreground',
        )}
      />
      <span className="text-sm font-medium">{config.label}</span>
      {isCurrent && (
        <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
          Current
        </span>
      )}
      {isSelected && (
        <div className="absolute top-2 right-2 h-5 w-5 rounded-full bg-primary flex items-center justify-center">
          <Check className="h-3 w-3 text-primary-foreground" />
        </div>
      )}
    </button>
  )
}

type CategoryRowProps = {
  config: QuestionCategoryConfig
  isSelected: boolean
  autoFocus: boolean
  onSelect: () => void
}

const CategoryRow: React.FC<CategoryRowProps> = ({
  config,
  isSelected,
  autoFocus,
  onSelect,
}) => {
  const Icon = config.icon
  return (
    <button
      type="button"
      onClick={onSelect}
      autoFocus={autoFocus}
      className={cn(
        'flex w-full items-center gap-3 p-3 text-left rounded-lg border-2 transition-all',
        'hover:border-primary/50 hover:shadow-md',
        isSelected ? 'border-primary bg-primary/5' : 'border-border',
      )}
    >
      <Icon
        className={cn(
          'h-6 w-6 shrink-0',
          isSelected ? 'text-primary' : 'text-muted-foreground',
        )}
      />
      <span className="flex flex-1 flex-col">
        <span className="text-sm font-medium">{config.label}</span>
        <span className="text-xs text-muted-foreground">
          {config.description}
        </span>
      </span>
      {isSelected && <Check className="h-4 w-4 shrink-0 text-primary" />}
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </button>
  )
}

type AttributeOptionCardProps = {
  option: QuestionAttributeOption
  isSelected: boolean
  onSelect: () => void
}

const AttributeOptionCard: React.FC<AttributeOptionCardProps> = ({
  option,
  isSelected,
  onSelect,
}) => {
  const Icon = option.icon
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      className={cn(
        'relative flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 transition-all',
        'hover:border-primary/50 hover:shadow-md',
        isSelected ? 'border-primary bg-primary/5 shadow-md' : 'border-border',
      )}
    >
      {Icon && (
        <Icon
          className={cn(
            'h-6 w-6',
            isSelected ? 'text-primary' : 'text-muted-foreground',
          )}
        />
      )}
      <span className="text-xs font-medium">{option.label}</span>
      {isSelected && (
        <div className="absolute top-2 right-2 h-5 w-5 rounded-full bg-primary flex items-center justify-center">
          <Check className="h-3 w-3 text-primary-foreground" />
        </div>
      )}
    </button>
  )
}

// A choice question already has a selection rule, set or not (no limit), so
// changing its type starts from that rule. Anything else has to choose.
function initialAttributeSelections(
  initialType: string | undefined,
  entity: SurveyEntity | undefined,
): Record<string, string> {
  const rules = questionAttributesConfig.find(
    (c) => c.attributeId === ATTRIBUTE_CHOICE_MIN_MAX,
  )
  if (!initialType || !rules?.questionTypes.includes(initialType)) return {}
  const current = (
    entity && 'attributes' in entity
      ? entity.attributes?.[ATTRIBUTE_CHOICE_MIN_MAX]
      : undefined
  ) as { max?: number } | undefined
  return {
    [ATTRIBUTE_CHOICE_MIN_MAX]: current?.max === 1 ? 'single' : 'multiple',
  }
}

function subquestionsWouldChange(
  entity: SurveyEntity | undefined,
  newType: string,
): boolean {
  const config = getMatrixTypeConfig(newType)
  if (!config) return false
  const subquestions =
    entity && 'subquestions' in entity ? (entity.subquestions ?? []) : []
  return subquestions.some(
    (sq: { type: string }) => sq.type !== config.defaultSubquestionType,
  )
}

export const QuestionTypeModal: React.FC<Props> = ({
  open,
  onOpenChange,
  onConfirm,
  initialType,
  entity,
}) => {
  // The parent remounts this component via `key={open}` on open/close, so
  // this initial state only needs to be computed once per mount rather than
  // reset in an effect keyed on `open`.
  const [selectedCategory, setSelectedCategory] = useState<string | null>(
    () =>
      (initialType &&
        (questionTypeOptions.find((t) => t.type === initialType)?.category ??
          null)) ||
      null,
  )
  const [selectedType, setSelectedType] = useState<string | null>(
    () => initialType ?? null,
  )
  const [initialSelections] = useState(() =>
    initialAttributeSelections(initialType, entity),
  )
  const [attributeSelections, setAttributeSelections] =
    useState(initialSelections)
  const [editingStep, setEditingStep] = useState<string>(() =>
    initialType ? 'type' : 'category',
  )
  const [showAlert, setShowAlert] = useState(false)
  // The category just backed out of, so focus returns to its row
  const [leftCategory, setLeftCategory] = useState<string | null>(null)

  const attributesFor = (type: string | null) =>
    questionAttributesConfig.filter(
      (c) => c.showInAddModal && !!type && c.questionTypes.includes(type),
    )
  const visibleAttributes = attributesFor(selectedType)
  const stepAttribute = visibleAttributes.find(
    (a) => a.attributeId === editingStep,
  )

  const selectedTypeConfig = questionTypeOptions.find(
    (c) => c.type === selectedType,
  )

  const category = questionCategories.find((c) => c.id === selectedCategory)

  const typesInCategory = questionTypeOptions.filter(
    (c) => c.category === selectedCategory,
  )

  const ungroupedTypesInCategory = typesInCategory.filter((c) => !c.subcategory)
  const subcategoryGroups = typesInCategory.reduce<
    Record<string, QuestionTypeOptionConfig[]>
  >((groups, card) => {
    if (!card.subcategory) return groups
    groups[card.subcategory] = [...(groups[card.subcategory] || []), card]
    return groups
  }, {})

  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategory(categoryId)
    setEditingStep('type')
  }

  const handleBack = () => {
    setLeftCategory(selectedCategory)
    setSelectedCategory(null)
  }

  const handleTypeSelect = (type: string) => {
    setSelectedType(type)
    const [first] = attributesFor(type)
    if (first) setEditingStep(first.attributeId)
  }

  const handleAttributeSelect = (attributeId: string, value: string) => {
    setAttributeSelections((prev) => ({ ...prev, [attributeId]: value }))
  }

  const buildAttributes = () => {
    const attributes: Record<
      string,
      string | number | boolean | { min: number; max: number }
    > = {}
    for (const attrConfig of visibleAttributes) {
      const selectedOption = attributeSelections[attrConfig.attributeId]
      // Leave an unchanged rule alone: it may carry custom min/max limits
      if (selectedOption === initialSelections[attrConfig.attributeId]) {
        continue
      }
      const option = attrConfig.options.find((o) => o.value === selectedOption)
      if (option) {
        attributes[attrConfig.attributeId] = option.attributeValue
      }
    }
    return attributes
  }

  const doConfirm = () => {
    if (!selectedType) return
    const attributes = buildAttributes()
    onConfirm({
      type: selectedType,
      attributes: Object.keys(attributes).length > 0 ? attributes : undefined,
    })
  }

  const handleConfirm = () => {
    if (!selectedType) return
    if (entity && subquestionsWouldChange(entity, selectedType)) {
      setShowAlert(true)
      return
    }
    doConfirm()
  }

  const isComplete =
    selectedType !== null &&
    visibleAttributes.every((a) => !!attributeSelections[a.attributeId])
  const isPickingType = !stepAttribute
  // Confirm stays enabled while browsing elsewhere, so say what it will apply
  const isSelectionHidden =
    isPickingType &&
    !!selectedTypeConfig &&
    selectedTypeConfig.category !== selectedCategory

  const renderTypeGrid = (cards: QuestionTypeOptionConfig[]) => (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      {cards.map((card) => (
        <QuestionTypeCard
          key={card.type}
          config={card}
          isSelected={selectedType === card.type}
          isCurrent={initialType === card.type}
          onSelect={() => handleTypeSelect(card.type)}
        />
      ))}
    </div>
  )

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {initialType ? 'Change Question Type' : 'Add Question'}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Select a question category, type, and any type-specific options
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {stepAttribute ? (
              <div className="space-y-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditingStep('type')}
                  autoFocus
                  className="-ml-2 px-2"
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Back
                </Button>
                <div>
                  <h3 className="text-sm font-medium">
                    {selectedTypeConfig?.label}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {stepAttribute.question}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {stepAttribute.options.map((option) => (
                    <AttributeOptionCard
                      key={option.value}
                      option={option}
                      isSelected={
                        attributeSelections[stepAttribute.attributeId] ===
                        option.value
                      }
                      onSelect={() =>
                        handleAttributeSelect(
                          stepAttribute.attributeId,
                          option.value,
                        )
                      }
                    />
                  ))}
                </div>
              </div>
            ) : !category ? (
              <div className="space-y-3">
                <Label className="text-sm font-medium">Select Category</Label>
                <div className="space-y-2">
                  {questionCategories.map((c) => (
                    <CategoryRow
                      key={c.id}
                      config={c}
                      isSelected={selectedTypeConfig?.category === c.id}
                      autoFocus={leftCategory === c.id}
                      onSelect={() => handleCategorySelect(c.id)}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleBack}
                  autoFocus
                  className="-ml-2 px-2"
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  All categories
                </Button>
                <h3 className="text-sm font-medium">{category.label}</h3>
                {ungroupedTypesInCategory.length > 0 &&
                  renderTypeGrid(ungroupedTypesInCategory)}
                {Object.entries(subcategoryGroups).map(
                  ([subcategory, cards]) => (
                    <div key={subcategory} className="space-y-2">
                      <Label className="text-xs font-medium text-muted-foreground">
                        {subcategory}
                      </Label>
                      {renderTypeGrid(cards)}
                    </div>
                  ),
                )}
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            {isSelectionHidden && (
              <p className="text-sm text-muted-foreground sm:mr-auto sm:self-center">
                Selected: {selectedTypeConfig.label}
              </p>
            )}
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={handleConfirm} disabled={!isComplete}>
              {initialType ? 'Change Type' : 'Add Question'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showAlert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Change question type?</AlertDialogTitle>
            <AlertDialogDescription>
              Changing to this matrix type will update all existing subquestions
              to match its default type.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowAlert(false)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowAlert(false)
                doConfirm()
              }}
            >
              Change type
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
