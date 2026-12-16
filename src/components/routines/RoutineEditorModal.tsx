import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  X, 
  Plus, 
  Minus,
  Trash2, 
  ChevronUp, 
  ChevronDown, 
  Search, 
  Dumbbell, 
  Check, 
  AlertCircle,
  Clock,
  Flame,
  Target,
  Sparkles,
  Copy,
  Layers,
  ArrowLeft,
  ArrowRight,
  Eye,
  Info,
  Archive,
  Timer,
  Zap,
  Activity,
  Split,
  Ungroup,
  Scale,
  BookmarkPlus,
  BookOpen,
  PanelRightClose,
  PanelRightOpen,
  Wifi,
  CloudCheck,
  RefreshCw,
  SlidersHorizontal,
  CalendarDays,
  ChevronRight,
  CheckCircle2
} from 'lucide-react';
import { 
  Exercise, 
  MuscleGroup, 
  RoutineExercise, 
  RoutineWorkout, 
  Student, 
  WorkoutRoutine,
  PrescriptionType,
  ExerciseGroupType,
  WorkoutTemplate,
  TrainingCycle
} from '../../types';
import { useApp } from '../../context/AppContext';
import { generateId, normalizeWorkoutRoutine } from '../../db/indexedDB';
import { formatPrescriptionSummary } from '../../utils/calculations';
import { ExerciseBankPanel } from './ExerciseBankPanel';
import { WorkoutExerciseCard } from './WorkoutExerciseCard';
import { StudentExerciseHistoryModal } from './StudentExerciseHistoryModal';
import { ReplaceExerciseModal } from './ReplaceExerciseModal';
import { TemplateSelectorModal } from '../templates/TemplateSelectorModal';
import { SaveRoutineAsTemplateModal } from '../templates/SaveRoutineAsTemplateModal';
import { CycleEditorModal } from '../cycles/CycleEditorModal';

interface RoutineEditorModalProps {
  student: Student;
  routineToEdit?: WorkoutRoutine | null;
  onClose: () => void;
  onSaved: (routine: WorkoutRoutine) => void;
}

const COMMON_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

const OBJECTIVE_PRESETS = [
  'Hipertrofia Muscular',
  'Força Máxima & Potência',
  'Emagrecimento & Definição',
  'Longevidade & Autonomia Funcional',
  'Condicionamento Geral',
  'Reabilitação & Postura',
  'Personalizado'
];

export const RoutineEditorModal: React.FC<RoutineEditorModalProps> = ({
  student,
  routineToEdit,
  onClose,
  onSaved
}) => {
  const { exerciseCatalog: exercises, saveRoutine, sessions, workoutTemplates, syncStatus, routines, trainingCycles, saveTrainingCycle } = useApp();

  // Initial normalized routine state
  const initialNormalized = useMemo(() => {
    if (routineToEdit) {
      return normalizeWorkoutRoutine(routineToEdit);
    }
    const newRoutineId = generateId('routine');
    return {
      id: newRoutineId,
      studentId: student.id,
      title: 'Rotina de Treinamento',
      name: 'Rotina de Treinamento',
      objective: student.goal || 'Hipertrofia Muscular',
      description: '',
      notes: '',
      status: 'active' as const,
      isArchived: false,
      version: 1,
      workouts: [
        {
          id: generateId('rw'),
          routineId: newRoutineId,
          letter: 'A',
          name: 'Treino A',
          description: '',
          order: 1,
          exercises: []
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }, [routineToEdit, student.id, student.goal]);

  // Routine Meta State
  const [title, setTitle] = useState<string>(initialNormalized.title);
  const [objective, setObjective] = useState<string>(initialNormalized.objective || 'Hipertrofia Muscular');
  const [notes, setNotes] = useState<string>(initialNormalized.notes || initialNormalized.description || '');
  const [isArchived, setIsArchived] = useState<boolean>(Boolean(initialNormalized.isArchived));

  // Workouts State (Array of RoutineWorkout inside this routine)
  const [workouts, setWorkouts] = useState<RoutineWorkout[]>(
    JSON.parse(JSON.stringify(initialNormalized.workouts))
  );

  // Active workout selection ('overview' or workout.id)
  const [activeTab, setActiveTab] = useState<string>(workouts[0]?.id || 'overview');

  // Exercise Side Panel visibility (in landscape) & drawer (in portrait/mobile)
  const [isBankPanelOpen, setIsBankPanelOpen] = useState<boolean>(true);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);

  // Substitution state
  const [replaceTargetExercise, setReplaceTargetExercise] = useState<RoutineExercise | null>(null);
  const [candidateReplacementExercise, setCandidateReplacementExercise] = useState<Exercise | null>(null);

  // History modal state
  const [historyModalData, setHistoryModalData] = useState<{ exerciseName: string; history: any } | null>(null);

  // Template Modals state
  const [showTemplateSelector, setShowTemplateSelector] = useState<boolean>(false);
  const [showSaveTemplateModal, setShowSaveTemplateModal] = useState<boolean>(false);

  // Drag and Drop state
  const [draggedExerciseId, setDraggedExerciseId] = useState<string | null>(null);

  // UI / Validation State
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveStatusText, setSaveStatusText] = useState<'saved' | 'saving' | 'offline'>('saved');

  // Guided workflow: identification -> workout construction -> periodization.
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [cycleMode, setCycleMode] = useState<'none' | 'existing' | 'new'>('none');
  const [selectedCycleId, setSelectedCycleId] = useState<string>('');
  const [selectedBlockId, setSelectedBlockId] = useState<string>('');
  const [cycleDraft, setCycleDraft] = useState<TrainingCycle | null>(null);
  const [showIntegratedCycleEditor, setShowIntegratedCycleEditor] = useState(false);
  const lastSavedRoutineSignatureRef = useRef<string | null>(null);

  const studentCycles = useMemo(
    () => (trainingCycles || []).filter(cycle => cycle.studentId === student.id),
    [trainingCycles, student.id]
  );

  const selectedCycle = useMemo(
    () => studentCycles.find(cycle => cycle.id === selectedCycleId) || null,
    [studentCycles, selectedCycleId]
  );

  // Active Workout Object
  const currentWorkout = useMemo(() => {
    return workouts.find(w => w.id === activeTab) || workouts[0] || null;
  }, [workouts, activeTab]);

  const currentWorkoutIndex = useMemo(() => {
    return workouts.findIndex(w => w.id === activeTab);
  }, [workouts, activeTab]);

  // Grouped structure calculation
  const groupedStructure = useMemo(() => {
    if (!currentWorkout) return [];
    
    interface UIBlock {
      type: 'standalone' | 'group';
      groupId?: string;
      groupType?: ExerciseGroupType;
      groupName?: string;
      groupRounds?: number;
      restBetweenExercises?: number;
      restAfterRound?: number;
      exercises: RoutineExercise[];
    }

    const blocks: UIBlock[] = [];
    const processedGroupIds = new Set<string>();

    for (let i = 0; i < currentWorkout.exercises.length; i++) {
      const ex = currentWorkout.exercises[i];
      if (ex.groupId && (ex.groupType === 'bi_set' || ex.groupType === 'tri_set' || ex.groupType === 'circuit')) {
        if (!processedGroupIds.has(ex.groupId)) {
          processedGroupIds.add(ex.groupId);
          const members = currentWorkout.exercises.filter(e => e.groupId === ex.groupId);
          blocks.push({
            type: 'group',
            groupId: ex.groupId,
            groupType: ex.groupType,
            groupName: ex.groupName || (ex.groupType === 'bi_set' ? 'BI-SET' : ex.groupType === 'tri_set' ? 'TRI-SET' : 'CIRCUITO'),
            groupRounds: ex.groupRounds || ex.targetSets || 3,
            restBetweenExercises: ex.restBetweenExercises ?? 0,
            restAfterRound: ex.restAfterRound ?? ex.restSeconds ?? 60,
            exercises: members
          });
        }
      } else {
        blocks.push({
          type: 'standalone',
          exercises: [ex]
        });
      }
    }

    return blocks;
  }, [currentWorkout]);

  // Add new workout tab
  const handleAddWorkout = () => {
    const nextOrder = workouts.length + 1;
    const letter = COMMON_LETTERS[(nextOrder - 1) % COMMON_LETTERS.length] || `W${nextOrder}`;
    const newW: RoutineWorkout = {
      id: generateId('rw'),
      routineId: initialNormalized.id,
      letter,
      name: `Treino ${letter}`,
      description: '',
      order: nextOrder,
      exercises: []
    };
    setWorkouts(prev => [...prev, newW]);
    setActiveTab(newW.id);
  };

  // Remove a workout tab
  const handleRemoveWorkout = (workoutId: string) => {
    if (workouts.length <= 1) {
      setValidationError('A rotina deve conter pelo menos um treino.');
      return;
    }
    const filtered = workouts.filter(w => w.id !== workoutId);
    setWorkouts(filtered);
    if (activeTab === workoutId) {
      setActiveTab(filtered[0]?.id || 'overview');
    }
  };

  // Duplicate a workout inside routine
  const handleDuplicateWorkout = (workoutId: string) => {
    const target = workouts.find(w => w.id === workoutId);
    if (!target) return;

    const nextOrder = workouts.length + 1;
    const letter = COMMON_LETTERS[(nextOrder - 1) % COMMON_LETTERS.length] || `W${nextOrder}`;
    
    // Remap group IDs so duplicate has fresh isolated groups
    const groupIdMap = new Map<string, string>();

    const duplicatedExercises: RoutineExercise[] = target.exercises.map(ex => {
      let newGroupId = ex.groupId;
      if (ex.groupId) {
        if (!groupIdMap.has(ex.groupId)) {
          groupIdMap.set(ex.groupId, generateId('grp'));
        }
        newGroupId = groupIdMap.get(ex.groupId);
      }
      return {
        ...ex,
        id: generateId('re'),
        groupId: newGroupId
      };
    });

    const newW: RoutineWorkout = {
      id: generateId('rw'),
      routineId: initialNormalized.id,
      letter,
      name: `${target.name} (Cópia)`,
      description: target.description,
      order: nextOrder,
      exercises: duplicatedExercises
    };

    setWorkouts(prev => [...prev, newW]);
    setActiveTab(newW.id);
  };

  // Move workout left / right
  const handleMoveWorkout = (index: number, direction: 'left' | 'right') => {
    if (direction === 'left' && index === 0) return;
    if (direction === 'right' && index === workouts.length - 1) return;

    const targetIndex = direction === 'left' ? index - 1 : index + 1;
    const list = [...workouts];
    const temp = list[index];
    list[index] = list[targetIndex];
    list[targetIndex] = temp;

    const reordered = list.map((w, idx) => ({ ...w, order: idx + 1 }));
    setWorkouts(reordered);
  };

  // Update workout metadata
  const handleUpdateCurrentWorkoutMeta = (updates: Partial<RoutineWorkout>) => {
    if (!currentWorkout) return;
    setWorkouts(prev => prev.map(w => w.id === currentWorkout.id ? { ...w, ...updates } : w));
  };

  // Add exercise to current active workout
  const handleAddExerciseToCurrentWorkout = (catalogEx: Exercise, targetGroupId?: string | null) => {
    if (!currentWorkout) return;

    // Detect default prescription type from catalog
    const rawType = catalogEx.recordType || 'weight_reps';
    let prescriptionType: PrescriptionType = 'weight_reps';
    if (rawType === 'isometry_time' || rawType === 'isometric') prescriptionType = 'isometric';
    else if (rawType === 'duration_time' || rawType === 'duration') prescriptionType = 'duration';
    else if (rawType === 'distance_cardio' || rawType === 'distance') prescriptionType = 'distance';
    else if (rawType === 'bodyweight_reps' || rawType === 'reps') prescriptionType = 'reps';
    else if (rawType === 'cardio') prescriptionType = 'cardio';

    // If targetGroupId is specified, adopt group settings
    const existingGroupEx = targetGroupId 
      ? currentWorkout.exercises.find(e => e.groupId === targetGroupId)
      : null;

    const newRoutineEx: RoutineExercise = {
      id: generateId('re'),
      exerciseId: catalogEx.id,
      exerciseName: catalogEx.name,
      muscleGroup: catalogEx.muscleGroup,
      order: currentWorkout.exercises.length + 1,
      prescriptionType,
      targetSets: existingGroupEx ? existingGroupEx.targetSets : 3,
      targetRepsMin: 10,
      targetRepsMax: 12,
      targetDurationSeconds: prescriptionType === 'isometric' || prescriptionType === 'duration' ? 30 : undefined,
      durationUnit: 'seconds',
      targetDistance: prescriptionType === 'distance' ? 200 : undefined,
      distanceUnit: 'meters',
      targetRPE: 8,
      restSeconds: catalogEx.defaultRestSeconds || 60,
      notes: '',
      recordType: prescriptionType,
      functionalTags: catalogEx.functionalTags,
      groupId: existingGroupEx ? existingGroupEx.groupId : undefined,
      groupType: existingGroupEx ? existingGroupEx.groupType : undefined,
      groupName: existingGroupEx ? existingGroupEx.groupName : undefined,
      groupRounds: existingGroupEx ? existingGroupEx.groupRounds : undefined,
      restBetweenExercises: existingGroupEx ? existingGroupEx.restBetweenExercises : undefined,
      restAfterRound: existingGroupEx ? existingGroupEx.restAfterRound : undefined
    };

    setWorkouts(prev => prev.map(w => {
      if (w.id === currentWorkout.id) {
        return {
          ...w,
          exercises: [...w.exercises, newRoutineEx]
        };
      }
      return w;
    }));

    setValidationError(null);
  };

  // Remove exercise from current workout
  const handleRemoveExercise = (exerciseId: string) => {
    if (!currentWorkout) return;
    setWorkouts(prev => prev.map(w => {
      if (w.id === currentWorkout.id) {
        const filtered = w.exercises.filter(e => e.id !== exerciseId);
        return {
          ...w,
          exercises: filtered.map((e, idx) => ({ ...e, order: idx + 1 }))
        };
      }
      return w;
    }));
  };

  // Duplicate single exercise inside current workout
  const handleDuplicateExercise = (exerciseId: string) => {
    if (!currentWorkout) return;
    const targetIdx = currentWorkout.exercises.findIndex(e => e.id === exerciseId);
    if (targetIdx === -1) return;

    const source = currentWorkout.exercises[targetIdx];
    const clone: RoutineExercise = {
      ...source,
      id: generateId('re'),
      exerciseName: `${source.exerciseName}`,
      order: targetIdx + 2
    };

    const list = [...currentWorkout.exercises];
    list.splice(targetIdx + 1, 0, clone);

    const reordered = list.map((e, idx) => ({ ...e, order: idx + 1 }));
    setWorkouts(prev => prev.map(w => w.id === currentWorkout.id ? { ...w, exercises: reordered } : w));
  };

  // Move exercise up/down
  const handleMoveExercise = (exerciseId: string, direction: 'up' | 'down') => {
    if (!currentWorkout) return;
    const index = currentWorkout.exercises.findIndex(e => e.id === exerciseId);
    if (index === -1) return;
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === currentWorkout.exercises.length - 1) return;

    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const list = [...currentWorkout.exercises];
    const temp = list[index];
    list[index] = list[targetIndex];
    list[targetIndex] = temp;

    const reordered = list.map((e, idx) => ({ ...e, order: idx + 1 }));

    setWorkouts(prev => prev.map(w => {
      if (w.id === currentWorkout.id) {
        return { ...w, exercises: reordered };
      }
      return w;
    }));
  };

  // Drag and Drop reordering
  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedExerciseId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDragOver = (e: React.DragEvent, overId: string) => {
    e.preventDefault();
    if (!draggedExerciseId || draggedExerciseId === overId || !currentWorkout) return;

    const fromIdx = currentWorkout.exercises.findIndex(e => e.id === draggedExerciseId);
    const toIdx = currentWorkout.exercises.findIndex(e => e.id === overId);
    if (fromIdx === -1 || toIdx === -1) return;

    const list = [...currentWorkout.exercises];
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);

    const reordered = list.map((e, idx) => ({ ...e, order: idx + 1 }));
    setWorkouts(prev => prev.map(w => w.id === currentWorkout.id ? { ...w, exercises: reordered } : w));
  };

  const handleDragEnd = () => {
    setDraggedExerciseId(null);
  };

  // Update specific exercise property
  const handleUpdateExerciseProp = <K extends keyof RoutineExercise>(
    exerciseId: string,
    field: K,
    value: RoutineExercise[K]
  ) => {
    if (!currentWorkout) return;
    setWorkouts(prev => prev.map(w => {
      if (w.id === currentWorkout.id) {
        return {
          ...w,
          exercises: w.exercises.map(ex => {
            if (ex.id === exerciseId) {
              const updated = { ...ex, [field]: value };
              if (field === 'targetSets' && ex.groupId) {
                updated.groupRounds = value as number;
              }
              return updated;
            }
            if (field === 'targetSets' && ex.groupId && ex.groupId === w.exercises.find(e => e.id === exerciseId)?.groupId) {
              return { ...ex, targetSets: value as number, groupRounds: value as number };
            }
            return ex;
          })
        };
      }
      return w;
    }));
  };

  // Group Management
  const handleCreateGroup = (type: ExerciseGroupType) => {
    if (!currentWorkout) return;
    const newGroupId = generateId('grp');
    // Open bank panel in drawer if on small screen
    setIsBankPanelOpen(true);
    setIsMobileDrawerOpen(true);
  };

  const handleMakeBiSetWithNext = (exerciseIndex: number) => {
    if (!currentWorkout || exerciseIndex >= currentWorkout.exercises.length - 1) return;
    const ex1 = currentWorkout.exercises[exerciseIndex];
    const newGroupId = generateId('grp');
    const rounds = ex1.targetSets || 3;

    setWorkouts(prev => prev.map(w => {
      if (w.id === currentWorkout.id) {
        return {
          ...w,
          exercises: w.exercises.map((e, idx) => {
            if (idx === exerciseIndex || idx === exerciseIndex + 1) {
              return {
                ...e,
                groupId: newGroupId,
                groupType: 'bi_set',
                groupName: 'BI-SET',
                groupRounds: rounds,
                targetSets: rounds,
                restBetweenExercises: 0,
                restAfterRound: 60
              };
            }
            return e;
          })
        };
      }
      return w;
    }));
  };

  const handleDissolveGroup = (groupId: string) => {
    if (!currentWorkout) return;
    setWorkouts(prev => prev.map(w => {
      if (w.id === currentWorkout.id) {
        return {
          ...w,
          exercises: w.exercises.map(e => {
            if (e.groupId === groupId) {
              return {
                ...e,
                groupId: undefined,
                groupType: undefined,
                groupName: undefined,
                groupRounds: undefined,
                restBetweenExercises: undefined,
                restAfterRound: undefined
              };
            }
            return e;
          })
        };
      }
      return w;
    }));
  };

  const handleUpdateGroupProps = (
    groupId: string, 
    updates: { 
      groupName?: string; 
      groupRounds?: number; 
      restBetweenExercises?: number; 
      restAfterRound?: number;
      groupType?: ExerciseGroupType;
    }
  ) => {
    if (!currentWorkout) return;
    setWorkouts(prev => prev.map(w => {
      if (w.id === currentWorkout.id) {
        return {
          ...w,
          exercises: w.exercises.map(e => {
            if (e.groupId === groupId) {
              return {
                ...e,
                ...updates,
                targetSets: updates.groupRounds !== undefined ? updates.groupRounds : e.targetSets
              };
            }
            return e;
          })
        };
      }
      return w;
    }));
  };

  const handleMoveGroupBlock = (groupId: string, direction: 'up' | 'down') => {
    if (!currentWorkout) return;
    const groupIndices: number[] = [];
    currentWorkout.exercises.forEach((e, idx) => {
      if (e.groupId === groupId) groupIndices.push(idx);
    });

    if (groupIndices.length === 0) return;
    const firstIdx = groupIndices[0];
    const lastIdx = groupIndices[groupIndices.length - 1];

    if (direction === 'up' && firstIdx === 0) return;
    if (direction === 'down' && lastIdx === currentWorkout.exercises.length - 1) return;

    const list = [...currentWorkout.exercises];
    if (direction === 'up') {
      const itemAbove = list[firstIdx - 1];
      list.splice(firstIdx - 1, 1);
      list.splice(lastIdx, 0, itemAbove);
    } else {
      const itemBelow = list[lastIdx + 1];
      list.splice(lastIdx + 1, 1);
      list.splice(firstIdx, 0, itemBelow);
    }

    const reordered = list.map((e, idx) => ({ ...e, order: idx + 1 }));
    setWorkouts(prev => prev.map(w => w.id === currentWorkout.id ? { ...w, exercises: reordered } : w));
  };

  // Substitution flow
  const handleInitiateReplace = (exercise: RoutineExercise) => {
    setReplaceTargetExercise(exercise);
    setIsBankPanelOpen(true);
    setIsMobileDrawerOpen(true);
  };

  const handleSelectReplacementFromBank = (candidate: Exercise) => {
    if (!replaceTargetExercise) return;
    setCandidateReplacementExercise(candidate);
  };

  const handleConfirmReplacement = (keepPrescription: boolean) => {
    if (!replaceTargetExercise || !candidateReplacementExercise || !currentWorkout) return;

    const rawType = candidateReplacementExercise.recordType || 'weight_reps';
    let newPrescriptionType: PrescriptionType = 'weight_reps';
    if (rawType === 'isometry_time' || rawType === 'isometric') newPrescriptionType = 'isometric';
    else if (rawType === 'duration_time' || rawType === 'duration') newPrescriptionType = 'duration';
    else if (rawType === 'distance_cardio' || rawType === 'distance') newPrescriptionType = 'distance';
    else if (rawType === 'bodyweight_reps' || rawType === 'reps') newPrescriptionType = 'reps';
    else if (rawType === 'cardio') newPrescriptionType = 'cardio';

    setWorkouts(prev => prev.map(w => {
      if (w.id === currentWorkout.id) {
        return {
          ...w,
          exercises: w.exercises.map(ex => {
            if (ex.id === replaceTargetExercise.id) {
              if (keepPrescription) {
                return {
                  ...ex,
                  exerciseId: candidateReplacementExercise.id,
                  exerciseName: candidateReplacementExercise.name,
                  muscleGroup: candidateReplacementExercise.muscleGroup,
                  functionalTags: candidateReplacementExercise.functionalTags,
                  // Prescription fields preserved
                  lastSuggestedLoad: undefined // DO NOT copy historical load of a different exercise
                };
              } else {
                return {
                  id: ex.id,
                  exerciseId: candidateReplacementExercise.id,
                  exerciseName: candidateReplacementExercise.name,
                  muscleGroup: candidateReplacementExercise.muscleGroup,
                  order: ex.order,
                  prescriptionType: newPrescriptionType,
                  targetSets: 3,
                  targetRepsMin: 10,
                  targetRepsMax: 12,
                  restSeconds: candidateReplacementExercise.defaultRestSeconds || 60,
                  targetRPE: 8,
                  functionalTags: candidateReplacementExercise.functionalTags,
                  groupId: ex.groupId,
                  groupType: ex.groupType,
                  groupName: ex.groupName,
                  groupRounds: ex.groupRounds
                };
              }
            }
            return ex;
          })
        };
      }
      return w;
    }));

    // Reset substitution state
    setReplaceTargetExercise(null);
    setCandidateReplacementExercise(null);
    setIsMobileDrawerOpen(false);
  };

  // Load from template
  const handleTemplateApplied = (appliedRoutine: WorkoutRoutine) => {
    if (!appliedRoutine) return;
    setTitle(appliedRoutine.title || appliedRoutine.name || title);
    setObjective(appliedRoutine.objective || objective);
    setNotes(appliedRoutine.notes || appliedRoutine.description || '');
    if (appliedRoutine.workouts && appliedRoutine.workouts.length > 0) {
      setWorkouts(JSON.parse(JSON.stringify(appliedRoutine.workouts)));
      setActiveTab(appliedRoutine.workouts[0]?.id || 'overview');
    }
  };

  // Save entire Routine
  const handleSaveAll = async () => {
    if (!title.trim()) {
      setValidationError('Informe o nome da rotina (ex: Hipertrofia ABC).');
      setActiveStep(1);
      return;
    }

    if (workouts.length === 0) {
      setValidationError('A rotina deve conter pelo menos 1 treino.');
      setActiveStep(2);
      return;
    }

    const hasAtLeastOneExercise = workouts.some(w => w.exercises.length > 0);
    if (!hasAtLeastOneExercise) {
      setValidationError('Adicione pelo menos 1 exercício em um dos treinos da rotina.');
      setActiveStep(2);
      return;
    }

    if (cycleMode === 'new' && !cycleDraft) {
      setValidationError('Configure o ciclo de treinamento antes de salvar.');
      setActiveStep(3);
      return;
    }

    if (cycleMode === 'existing' && (!selectedCycleId || !selectedBlockId || !selectedCycle)) {
      setValidationError('Selecione um ciclo e um bloco para vincular esta rotina.');
      setActiveStep(3);
      return;
    }

    setIsSaving(true);
    setValidationError(null);
    setSaveStatusText('saving');
    let routineWasPersisted = false;

    try {
      const routineId = routineToEdit?.id || initialNormalized.id;
      const normalizedWorkouts: RoutineWorkout[] = workouts.map((w, wIdx) => ({
        ...w,
        routineId,
        letter: w.letter.trim().toUpperCase() || String.fromCharCode(65 + (wIdx % 26)),
        name: w.name.trim() || `Treino ${w.letter}`,
        order: wIdx + 1,
        exercises: w.exercises.map((ex, exIdx) => ({
          ...ex,
          order: exIdx + 1
        }))
      }));

      const routineToSave: WorkoutRoutine = {
        id: routineId,
        studentId: student.id,
        title: title.trim(),
        name: title.trim(),
        objective: objective.trim(),
        description: notes.trim(),
        notes: notes.trim(),
        status: isArchived ? 'archived' : 'active',
        isArchived,
        version: (routineToEdit?.version || 0) + 1,
        workouts: normalizedWorkouts,
        createdAt: routineToEdit?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const routineSignature = JSON.stringify({
        title: routineToSave.title,
        objective: routineToSave.objective,
        notes: routineToSave.notes,
        status: routineToSave.status,
        workouts: routineToSave.workouts
      });

      // Save the routine first so every cycle block can safely reference a persisted routine.
      // If cycle persistence fails, a retry will not create another routine version.
      if (lastSavedRoutineSignatureRef.current !== routineSignature) {
        await saveRoutine(routineToSave);
        lastSavedRoutineSignatureRef.current = routineSignature;
      }
      routineWasPersisted = true;

      let cycleToPersist: TrainingCycle | null = null;

      if (cycleMode === 'new') {
        cycleToPersist = cycleDraft ? {
          ...cycleDraft,
          studentId: student.id,
          blocks: cycleDraft.blocks.map(block => ({
            ...block,
            routineTitleSnapshot: block.routineId === routineToSave.id
              ? routineToSave.title
              : block.routineTitleSnapshot
          })),
          updatedAt: new Date().toISOString()
        } : null;
      } else if (cycleMode === 'existing') {
        if (cycleDraft) {
          cycleToPersist = { ...cycleDraft, updatedAt: new Date().toISOString() };
        } else {
          const targetCycle = selectedCycle;
          const targetBlock = targetCycle?.blocks.find(block => block.id === selectedBlockId);
          if (!targetCycle || !targetBlock) {
            throw new Error('Ciclo ou bloco selecionado não encontrado.');
          }

          const routineChanged = targetBlock.routineId && targetBlock.routineId !== routineToSave.id;
          cycleToPersist = {
            ...targetCycle,
            blocks: targetCycle.blocks.map(block => block.id !== selectedBlockId ? block : ({
              ...block,
              routineId: routineToSave.id,
              routineTitleSnapshot: routineToSave.title,
              routineHistory: routineChanged ? [
                ...(block.routineHistory || []),
                {
                  id: generateId('bch'),
                  date: new Date().toISOString(),
                  previousRoutineId: block.routineId,
                  previousRoutineTitle: block.routineTitleSnapshot,
                  newRoutineId: routineToSave.id,
                  newRoutineTitle: routineToSave.title,
                  note: 'Vinculada pelo editor guiado de rotinas.'
                }
              ] : (block.routineHistory || [])
            })),
            updatedAt: new Date().toISOString()
          };
        }
      }

      if (cycleToPersist) {
        await saveTrainingCycle(cycleToPersist);
      }

      setSaveStatusText('saved');
      onSaved(routineToSave);
      onClose();
    } catch (err) {
      console.error('Error saving routine or integrated cycle:', err);
      setValidationError(routineWasPersisted
        ? 'A rotina já foi salva, mas houve uma falha ao salvar o ciclo. Confira a conexão e tente novamente; a rotina não será duplicada.'
        : 'Erro ao salvar rotina. Verifique os dados e tente novamente.');
      setSaveStatusText('offline');
    } finally {
      setIsSaving(false);
    }
  };

  const totalExercisesInRoutine = workouts.reduce((sum, w) => sum + w.exercises.length, 0);

  // Current routine object for template saving
  const currentRoutineForTemplate: WorkoutRoutine = useMemo(() => ({
    id: routineToEdit?.id || initialNormalized.id,
    studentId: student.id,
    title: title.trim() || 'Modelo de Treino',
    name: title.trim() || 'Modelo de Treino',
    objective: objective.trim(),
    description: notes.trim(),
    notes: notes.trim(),
    status: 'active',
    isArchived: false,
    version: 1,
    workouts: workouts,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }), [routineToEdit, initialNormalized.id, student.id, title, objective, notes, workouts]);

  const cycleRoutines = useMemo(() => {
    const savedStudentRoutines = (routines || []).filter(routine => routine.studentId === student.id);
    return [currentRoutineForTemplate, ...savedStudentRoutines.filter(routine => routine.id !== currentRoutineForTemplate.id)];
  }, [routines, student.id, currentRoutineForTemplate]);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-0 sm:p-2 md:p-3 overflow-hidden animate-in fade-in duration-200">
      
      {/* WORKSPACE CONTAINER */}
      <div className="bg-white border border-[#E5E7EB] sm:rounded-3xl w-full h-full sm:h-[96vh] sm:max-h-[96vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* ========================================================
            TOP WORKSPACE HEADER (TFIVE PRO)
           ======================================================== */}
        <div className="px-3.5 sm:px-5 py-3 border-b border-[#E5E7EB] flex items-center justify-between bg-white shrink-0 gap-3">
          
          {/* Left: Routine info */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#374151]/15 border border-[#E5E7EB] flex items-center justify-center text-[#374151] shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-[#374151]">
                  {routineToEdit ? 'Prescrição de Treino' : 'Novo Criador de Treinos'}
                </span>
                <span className="text-xs text-[#4B5563]">•</span>
                <span className="text-xs text-[#4B5563] truncate font-bold">
                  {student.name}
                </span>
              </div>
              <h2 className="text-sm sm:text-base font-bold text-[#1F2937] tracking-tight truncate">
                {title || 'Rotina de Treinamento'}
              </h2>
            </div>
          </div>

          {/* Center: Save State Indicator */}
          <div className="hidden md:flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E5E7EB] text-[11px] font-mono-nums font-bold">
              {saveStatusText === 'saving' ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  <span className="text-amber-400">SALVANDO...</span>
                </>
              ) : saveStatusText === 'saved' ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span className="text-emerald-400">SALVO LOCALMENTE</span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-[#71717A]" />
                  <span className="text-[#4B5563]">OFFLINE</span>
                </>
              )}
            </div>
          </div>

          {/* Right: Template actions & Close */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Usar Modelo */}
            <button
              type="button"
              onClick={() => setShowTemplateSelector(true)}
              className="hidden sm:flex px-3 py-1.5 rounded-xl bg-white hover:bg-[#F3F4F6] text-[#4B5563] hover:text-[#111827] border border-[#E5E7EB] text-xs font-bold items-center gap-1.5 transition-all"
              title="Carregar de um modelo pré-configurado"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#374151]" />
              <span>Usar Modelo</span>
            </button>

            {/* Salvar como Modelo */}
            <button
              type="button"
              onClick={() => setShowSaveTemplateModal(true)}
              className="hidden lg:flex px-3 py-1.5 rounded-xl bg-white hover:bg-[#F3F4F6] text-[#4B5563] hover:text-[#111827] border border-[#E5E7EB] text-xs font-bold items-center gap-1.5 transition-all"
              title="Salvar esta rotina como modelo na biblioteca"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-amber-500" />
              <span>Salvar Modelo</span>
            </button>

            {/* Toggle Exercise Bank Panel (Landscape/Desktop) */}
            <button
              type="button"
              onClick={() => setIsBankPanelOpen(!isBankPanelOpen)}
              className="hidden lg:flex p-2 rounded-xl bg-white hover:bg-[#F3F4F6] text-[#4B5563] hover:text-[#111827] border border-[#E5E7EB] transition-colors"
              title={isBankPanelOpen ? 'Recolher banco de exercícios' : 'Expandir banco de exercícios'}
            >
              {isBankPanelOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4 text-[#374151]" />}
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-[#27272A]/70 hover:bg-[#27272A] text-[#4B5563] hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

        </div>

        {/* ========================================================
            3-COLUMN WORKSPACE (TABLET LANDSCAPE & DESKTOP)
           ======================================================== */}
        {/* Guided workflow progress */}
        <div className="px-4 sm:px-6 py-3 border-b border-[#E5E7EB] bg-[#F8F9FA] shrink-0">
          <div className="max-w-5xl mx-auto flex items-center gap-2 sm:gap-4">
            {[
              { id: 1 as const, title: 'Identificação', detail: 'Dados da rotina' },
              { id: 2 as const, title: 'Montagem', detail: 'Treinos e exercícios' },
              { id: 3 as const, title: 'Periodização', detail: 'Ciclos e blocos' }
            ].map((step, index) => (
              <React.Fragment key={step.id}>
                <button
                  type="button"
                  onClick={() => setActiveStep(step.id)}
                  className="flex items-center gap-2 min-w-0 text-left"
                >
                  <span className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black shrink-0 border transition-colors ${
                    activeStep === step.id
                      ? 'bg-[#1F2937] text-white border-[#1F2937]'
                      : activeStep > step.id
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-white text-[#6B7280] border-[#D1D5DB]'
                  }`}>
                    {activeStep > step.id ? <CheckCircle2 className="w-4 h-4" /> : step.id}
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-[11px] sm:text-xs font-bold truncate ${activeStep === step.id ? 'text-[#111827]' : 'text-[#6B7280]'}`}>{step.title}</span>
                    <span className="hidden sm:block text-[10px] text-[#9CA3AF] truncate">{step.detail}</span>
                  </span>
                </button>
                {index < 2 && <div className={`h-px flex-1 min-w-3 ${activeStep > step.id ? 'bg-emerald-300' : 'bg-[#D1D5DB]'}`} />}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* STEP 1 — ROUTINE IDENTIFICATION */}
        {activeStep === 1 && (
          <div className="flex-1 overflow-y-auto bg-[#F8F9FA] p-4 sm:p-7">
            <div className="max-w-3xl mx-auto space-y-5">
              <div>
                <span className="text-[10px] font-black uppercase tracking-[0.18em] text-[#6B7280]">Etapa 01 · Configuração</span>
                <h3 className="text-xl sm:text-2xl font-bold text-[#111827] mt-1">Identifique a rotina</h3>
                <p className="text-sm text-[#6B7280] mt-1">Defina o objetivo e as informações que orientarão a prescrição.</p>
              </div>

              <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 sm:p-6 space-y-5 shadow-sm">
                <div className="flex items-center gap-3 pb-4 border-b border-[#F3F4F6]">
                  <div className="w-10 h-10 rounded-xl bg-[#F3F4F6] text-[#374151] flex items-center justify-center"><Target className="w-5 h-5" /></div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">Aluno</p>
                    <p className="text-sm font-bold text-[#1F2937] truncate">{student.name}</p>
                  </div>
                  <div className="ml-auto text-right">
                    <p className="text-[10px] text-[#9CA3AF] uppercase tracking-wider">Status</p>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#4B5563] mt-1">
                      <input type="checkbox" checked={!isArchived} onChange={e => setIsArchived(!e.target.checked)} className="rounded border-[#D1D5DB] text-[#1F2937] focus:ring-[#9CA3AF]" />
                      {isArchived ? 'Arquivada' : 'Ativa'}
                    </label>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#374151]">Nome da rotina *</label>
                  <input
                    autoFocus
                    type="text"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    placeholder="Ex.: Hipertrofia · 4 dias"
                    className="w-full px-4 py-3 rounded-xl border border-[#D1D5DB] bg-white text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#9CA3AF]/40 focus:border-[#6B7280]"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#374151]">Objetivo principal</label>
                  <input
                    type="text"
                    list="guided-objective-presets"
                    value={objective}
                    onChange={e => setObjective(e.target.value)}
                    placeholder="Selecione ou escreva o objetivo"
                    className="w-full px-4 py-3 rounded-xl border border-[#D1D5DB] bg-white text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#9CA3AF]/40 focus:border-[#6B7280]"
                  />
                  <datalist id="guided-objective-presets">
                    {OBJECTIVE_PRESETS.map(preset => <option key={preset} value={preset} />)}
                  </datalist>
                  <div className="flex flex-wrap gap-2">
                    {OBJECTIVE_PRESETS.slice(0, 5).map(preset => (
                      <button key={preset} type="button" onClick={() => setObjective(preset)} className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-semibold transition-colors ${objective === preset ? 'bg-[#1F2937] text-white border-[#1F2937]' : 'bg-white text-[#6B7280] border-[#E5E7EB] hover:border-[#9CA3AF]'}`}>
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#374151]">Orientações gerais (opcional)</label>
                  <textarea
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    rows={4}
                    placeholder="Restrições, prioridades, observações para a prescrição..."
                    className="w-full px-4 py-3 rounded-xl border border-[#D1D5DB] bg-white text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#9CA3AF]/40 focus:border-[#6B7280] resize-y"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 flex items-start gap-3">
                <Info className="w-4 h-4 text-[#6B7280] mt-0.5 shrink-0" />
                <p className="text-xs text-[#6B7280] leading-relaxed">Você poderá voltar a esta etapa para alterar o nome, objetivo e orientações antes de salvar.</p>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3 — INTEGRATED TRAINING CYCLE */}
        {activeStep === 3 && (
          <div className="flex-1 overflow-y-auto bg-[#F8F9FA] p-4 sm:p-7">
            <div className="max-w-4xl mx-auto space-y-5">
              <div>
                <span className="text-[10px] font-black uppercase tracking-[0.18em] text-[#6B7280]">Etapa 03 · Periodização</span>
                <h3 className="text-xl sm:text-2xl font-bold text-[#111827] mt-1">Conecte a rotina ao planejamento</h3>
                <p className="text-sm text-[#6B7280] mt-1">Vincule esta prescrição a um ciclo existente ou configure um novo ciclo sem sair do fluxo.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  { value: 'none' as const, title: 'Sem ciclo agora', description: 'Salvar apenas a rotina' },
                  { value: 'existing' as const, title: 'Ciclo existente', description: 'Associar a um bloco planejado' },
                  { value: 'new' as const, title: 'Novo ciclo', description: 'Criar a periodização agora' }
                ].map(option => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setCycleMode(option.value);
                      setCycleDraft(null);
                      setValidationError(null);
                      if (option.value === 'existing' && studentCycles.length > 0) {
                        const preferred = studentCycles.find(c => c.status === 'current' || c.status === 'planned') || studentCycles[0];
                        setSelectedCycleId(preferred.id);
                        setSelectedBlockId(preferred.blocks[0]?.id || '');
                      }
                    }}
                    className={`text-left p-4 rounded-2xl border transition-all ${cycleMode === option.value ? 'bg-white border-[#374151] ring-2 ring-[#374151]/10 shadow-sm' : 'bg-white border-[#E5E7EB] hover:border-[#9CA3AF]'}`}
                  >
                    <span className={`w-8 h-8 rounded-xl flex items-center justify-center mb-3 ${cycleMode === option.value ? 'bg-[#1F2937] text-white' : 'bg-[#F3F4F6] text-[#6B7280]'}`}>
                      {option.value === 'none' ? <X className="w-4 h-4" /> : option.value === 'existing' ? <Layers className="w-4 h-4" /> : <CalendarDays className="w-4 h-4" />}
                    </span>
                    <span className="block text-sm font-bold text-[#1F2937]">{option.title}</span>
                    <span className="block text-xs text-[#6B7280] mt-1">{option.description}</span>
                  </button>
                ))}
              </div>

              {cycleMode === 'existing' && (
                <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 sm:p-5 space-y-4">
                  {studentCycles.length === 0 ? (
                    <p className="text-sm text-[#6B7280]">Este aluno ainda não possui ciclos cadastrados. Selecione “Novo ciclo” para criar o primeiro.</p>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-[#374151]">Ciclo de treinamento</label>
                        <select
                          value={selectedCycleId}
                          onChange={e => {
                            setSelectedCycleId(e.target.value);
                            setSelectedBlockId(studentCycles.find(c => c.id === e.target.value)?.blocks[0]?.id || '');
                            setCycleDraft(null);
                          }}
                          className="w-full px-3 py-3 rounded-xl border border-[#D1D5DB] bg-white text-sm text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#9CA3AF]/40"
                        >
                          <option value="">Selecione um ciclo</option>
                          {studentCycles.map(cycle => (
                            <option key={cycle.id} value={cycle.id}>{cycle.name} · {cycle.totalWeeks} semanas · {cycle.status === 'current' ? 'Atual' : cycle.status === 'planned' ? 'Planejado' : cycle.status === 'completed' ? 'Concluído' : 'Arquivado'}</option>
                          ))}
                        </select>
                      </div>
                      {selectedCycle && (
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-[#374151]">Bloco que receberá esta rotina</label>
                          <select
                            value={selectedBlockId}
                            onChange={e => { setSelectedBlockId(e.target.value); setCycleDraft(null); }}
                            className="w-full px-3 py-3 rounded-xl border border-[#D1D5DB] bg-white text-sm text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#9CA3AF]/40"
                          >
                            <option value="">Selecione um bloco</option>
                            {selectedCycle.blocks.map(block => (
                              <option key={block.id} value={block.id}>{block.order}. {block.name} · {block.durationWeeks} sem.</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setShowIntegratedCycleEditor(true)}
                            className="text-xs font-semibold text-[#374151] hover:text-[#111827] underline underline-offset-2"
                          >
                            Editar estrutura e duração do ciclo
                          </button>
                          {selectedCycle.blocks.find(block => block.id === selectedBlockId)?.routineId && selectedCycle.blocks.find(block => block.id === selectedBlockId)?.routineId !== currentRoutineForTemplate.id && (
                            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">Este bloco já possui outra rotina associada. Ao salvar, o vínculo será atualizado e o histórico da alteração será preservado.</p>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {cycleMode === 'new' && (
                <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 sm:p-5 space-y-3">
                  {studentCycles.some(cycle => cycle.status === 'current') && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                      Este aluno já possui um ciclo atual. Se o novo ciclo for salvo com status “Atual”, a regra do TFIVE PRO concluirá automaticamente o ciclo atual anterior. Você pode escolher “Planejado” no editor para evitar essa transição agora.
                    </div>
                  )}
                  {cycleDraft ? (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-[#1F2937]">{cycleDraft.name}</p>
                          <p className="text-xs text-[#6B7280] mt-1">{cycleDraft.totalWeeks} semanas · {cycleDraft.blocks.length} blocos · início {cycleDraft.startDate}</p>
                        </div>
                        <span className="text-[10px] px-2 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold">Configurado</span>
                      </div>
                      <div className="space-y-2">
                        {cycleDraft.blocks.map((block, index) => (
                          <div key={block.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#F8F9FA] border border-[#E5E7EB] px-3 py-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#1F2937]">{index + 1}. {block.name}</p>
                              <p className="text-[10px] text-[#6B7280]">{block.durationWeeks} semanas · {block.routineId === currentRoutineForTemplate.id ? 'Esta rotina vinculada' : block.routineTitleSnapshot || 'Sem rotina vinculada'}</p>
                            </div>
                            <span className="text-[10px] text-[#6B7280] whitespace-nowrap">{block.startDate} – {block.endDate}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div>
                      <p className="text-sm font-semibold text-[#1F2937]">Configure a periodização desta rotina.</p>
                      <p className="text-xs text-[#6B7280] mt-1">O editor de ciclos será aberto dentro deste processo e retornará para esta etapa.</p>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowIntegratedCycleEditor(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1F2937] hover:bg-[#374151] text-white text-xs font-bold transition-colors"
                  >
                    <CalendarDays className="w-4 h-4" />
                    {cycleDraft ? 'Editar configuração do ciclo' : 'Configurar novo ciclo'}
                  </button>
                </div>
              )}

              {validationError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />{validationError}
                </div>
              )}
            </div>
          </div>
        )}

        {activeStep === 2 && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
          {validationError && (
            <div className="mx-3 mt-3 sm:mx-5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 flex items-center gap-2 shrink-0">
              <AlertCircle className="w-4 h-4 shrink-0" />{validationError}
            </div>
          )}
          {/* WORKOUT SWITCHER — horizontal, compact and available on every screen */}
          <div className="px-4 sm:px-6 py-3 bg-white border-b border-[#E5E7EB] shrink-0">
            <div className="flex items-center justify-between gap-3 mb-2.5">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9CA3AF]">Montagem da rotina</p>
                <p className="text-xs text-[#4B5563] mt-0.5">{workouts.length} treinos <span className="mx-1 text-[#D1D5DB]">·</span> {totalExercisesInRoutine} exercícios prescritos</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsBankPanelOpen(value => !value);
                    if (window.innerWidth < 1024) setIsMobileDrawerOpen(true);
                  }}
                  className="px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[#374151] text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Banco de exercícios</span>
                  <span className="sm:hidden">Exercícios</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddWorkout}
                  className="px-3 py-2 rounded-xl bg-[#1F2937] hover:bg-[#374151] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Novo treino</span>
                </button>
              </div>
            </div>
            <div className="flex items-stretch gap-2 overflow-x-auto pb-1 scrollbar-none">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className={`min-w-[112px] px-3 py-2.5 rounded-xl border text-left shrink-0 transition-all ${
                  activeTab === 'overview'
                    ? 'bg-[#1F2937] border-[#1F2937] text-white shadow-sm'
                    : 'bg-[#F9FAFB] border-[#E5E7EB] text-[#4B5563] hover:border-[#9CA3AF]'
                }`}
              >
                <span className="block text-xs font-bold">Visão geral</span>
                <span className={`block text-[10px] mt-1 ${activeTab === 'overview' ? 'text-white/70' : 'text-[#9CA3AF]'}`}>Todos os treinos</span>
              </button>
              {workouts.map((w, idx) => {
                const isActive = activeTab === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setActiveTab(w.id)}
                    className={`min-w-[138px] max-w-[190px] px-3 py-2.5 rounded-xl border text-left shrink-0 transition-all ${
                      isActive
                        ? 'bg-[#F3F4F6] border-[#6B7280] ring-1 ring-[#6B7280]/20'
                        : 'bg-white border-[#E5E7EB] hover:border-[#9CA3AF]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${isActive ? 'bg-[#1F2937] text-white' : 'bg-[#F3F4F6] text-[#374151]'}`}>
                        {w.letter || String.fromCharCode(65 + idx)}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-[#1F2937] truncate">{w.name || `Treino ${w.letter}`}</span>
                        <span className="block text-[10px] text-[#9CA3AF] mt-0.5">{w.exercises.length} {w.exercises.length === 1 ? 'exercício' : 'exercícios'}</span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 flex flex-row min-h-0 overflow-hidden relative">
          <div className="hidden lg:flex w-64 xl:w-72 bg-[#F8F9FA] border-r border-[#E5E7EB] p-4 flex-col justify-between overflow-y-auto shrink-0 gap-4">
            
            <div className="space-y-4">
              
              {/* Validation Alert */}
              {validationError && (
                <div className="p-3 rounded-2xl bg-[#374151]/15 border border-[#374151]/40 flex items-center gap-2 text-xs text-white">
                  <AlertCircle className="w-4 h-4 text-[#374151] shrink-0" />
                  <span className="text-[11px] leading-tight">{validationError}</span>
                </div>
              )}

              {/* Workouts Navigation Column (A, B, C, D) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#4B5563]">
                    Treinos ({workouts.length})
                  </span>
                  <span className="text-[10px] font-mono-nums text-[#4B5563]">
                    {totalExercisesInRoutine} ex
                  </span>
                </div>

                {/* Workout Tabs List */}
                <div className="space-y-1.5">
                  {workouts.map((w, idx) => {
                    const isActive = activeTab === w.id;
                    return (
                      <div
                        key={w.id}
                        onClick={() => setActiveTab(w.id)}
                        className={`p-2.5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-2.5 group select-none ${
                          isActive
                            ? 'bg-[#374151] border-[#374151] text-white shadow-md shadow-xs font-bold'
                            : 'bg-white hover:bg-[#F9FAFB] border-[#E5E7EB] hover:border-[#D1D5DB] text-[#4B5563] hover:text-[#111827]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`w-6 h-6 rounded-lg font-mono-nums font-black text-xs flex items-center justify-center shrink-0 ${
                            isActive ? 'bg-black/30 text-white' : 'bg-white text-[#374151]'
                          }`}>
                            {w.letter || String.fromCharCode(65 + idx)}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs truncate font-bold leading-tight">
                              {w.name || `Treino ${w.letter}`}
                            </p>
                            <p className={`text-[10px] truncate ${isActive ? 'text-white/80' : 'text-[#4B5563]'}`}>
                              {w.exercises.length} {w.exercises.length === 1 ? 'exercício' : 'exercícios'}
                            </p>
                          </div>
                        </div>

                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          isActive ? 'bg-white text-black' : 'bg-white text-[#4B5563]'
                        }`}>
                          {w.exercises.length}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Add Workout Button */}
                <button
                  type="button"
                  onClick={handleAddWorkout}
                  className="w-full py-2.5 rounded-2xl bg-white hover:bg-[#F9FAFB] text-[#374151] hover:text-[#111827] border border-dashed border-[#374151]/40 hover:border-[#374151] text-xs font-bold flex items-center justify-center gap-1.5 transition-all mt-2"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Novo Treino</span>
                </button>
              </div>

            </div>

            {/* Overview / All Workouts button */}
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`w-full py-2 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all border ${
                activeTab === 'overview'
                  ? 'bg-[#1F2937] text-white border-[#1F2937] shadow-sm'
                  : 'bg-white hover:bg-[#F3F4F6] text-[#4B5563] hover:text-[#1F2937] border-[#E5E7EB]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Visão Geral da Rotina</span>
            </button>

          </div>

          {/* MAIN EDITOR + OPTIONAL EXERCISE BANK */}
          <div className="flex-1 flex flex-row min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-[#F8F9FA] min-w-0">
            
            {/* TAB CONTENT: VISÃO GERAL */}
            {activeTab === 'overview' && (
              <div className="bg-white border border-[#E5E7EB] rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#1F2937] uppercase tracking-wider flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#374151]" />
                    <span>Estrutura Completa da Rotina</span>
                  </h3>
                  <span className="text-xs text-[#4B5563]">
                    {workouts.length} {workouts.length === 1 ? 'treino' : 'treinos'} • {totalExercisesInRoutine} exercícios prescritos
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 pt-2">
                  {workouts.map((w) => (
                    <div 
                      key={w.id} 
                      className="bg-white border border-[#E5E7EB] rounded-2xl p-4 flex flex-col justify-between space-y-3 hover:border-[#374151]/50 transition-all cursor-pointer group"
                      onClick={() => setActiveTab(w.id)}
                    >
                      <div>
                        <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-[#374151]/20 text-[#374151] font-black text-xs flex items-center justify-center">
                              {w.letter}
                            </span>
                            <span className="text-xs font-bold text-[#1F2937] group-hover:text-[#374151] transition-colors">
                              {w.name}
                            </span>
                          </div>
                          <span className="text-[10px] text-[#4B5563]">
                            {w.exercises.length} ex
                          </span>
                        </div>

                        {w.exercises.length > 0 ? (
                          <div className="space-y-1.5 pt-2">
                            {w.exercises.slice(0, 6).map((ex, exIdx) => (
                              <div key={ex.id || exIdx} className="flex items-center justify-between text-[11px] text-[#4B5563]">
                                <div className="flex items-center gap-1.5 truncate max-w-[170px]">
                                  {ex.groupId && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#374151] shrink-0" />
                                  )}
                                  <span className="truncate">{ex.exerciseName}</span>
                                </div>
                                <span className="font-mono-nums text-[#4B5563] text-[10px] shrink-0">
                                  {formatPrescriptionSummary(ex)}
                                </span>
                              </div>
                            ))}
                            {w.exercises.length > 6 && (
                              <p className="text-[10px] text-[#4B5563] italic">
                                + {w.exercises.length - 6} outros exercícios...
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-[#4B5563] italic py-3 text-center">
                            Nenhum exercício prescrito
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTab(w.id);
                        }}
                        className="w-full py-1.5 rounded-xl bg-white group-hover:bg-[#374151] text-[#4B5563] group-hover:text-white text-[11px] font-bold transition-all text-center"
                      >
                        Editar Treino {w.letter}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB CONTENT: ACTIVE WORKOUT EDITOR */}
            {activeTab !== 'overview' && currentWorkout && (
              <div className="space-y-4">
                
                {/* Workout Sub-Header (Letter, Name, Actions) */}
                <div className="bg-white border border-[#E5E7EB] rounded-3xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-1 items-center gap-3 min-w-0">
                    
                    {/* Letter Selector */}
                    <div className="w-12 shrink-0">
                      <label className="block text-[10px] font-bold uppercase text-[#4B5563] mb-1">
                        Letra
                      </label>
                      <input
                        type="text"
                        value={currentWorkout.letter}
                        maxLength={2}
                        onChange={e => handleUpdateCurrentWorkoutMeta({ letter: e.target.value.toUpperCase() })}
                        className="w-full bg-white border border-[#E5E7EB] focus:border-[#374151] rounded-xl py-1.5 text-center text-sm font-black text-[#374151] uppercase focus:outline-none"
                      />
                    </div>

                    {/* Workout Name */}
                    <div className="flex-1 min-w-0">
                      <label className="block text-[10px] font-bold uppercase text-[#4B5563] mb-1">
                        Nome / Foco do Treino
                      </label>
                      <input
                        type="text"
                        value={currentWorkout.name}
                        onChange={e => handleUpdateCurrentWorkoutMeta({ name: e.target.value })}
                        placeholder="Ex: Peito + Tríceps, Pernas Completo, Costas & Bíceps..."
                        className="w-full bg-white border border-[#E5E7EB] focus:border-[#374151] rounded-xl px-3 py-1.5 text-xs font-bold text-[#1F2937] placeholder-[#9CA3AF] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Workout Actions (Duplicate, Reorder, Delete) */}
                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMoveWorkout(currentWorkoutIndex, 'left')}
                      disabled={currentWorkoutIndex === 0}
                      className="p-2 rounded-xl bg-white hover:bg-[#F3F4F6] text-[#4B5563] hover:text-[#1F2937] disabled:opacity-80 border border-[#E5E7EB] transition-colors"
                      title="Mover treino para a esquerda"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleMoveWorkout(currentWorkoutIndex, 'right')}
                      disabled={currentWorkoutIndex === workouts.length - 1}
                      className="p-2 rounded-xl bg-white hover:bg-[#F3F4F6] text-[#4B5563] hover:text-[#1F2937] disabled:opacity-80 border border-[#E5E7EB] transition-colors"
                      title="Mover treino para a direita"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDuplicateWorkout(currentWorkout.id)}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-[#F3F4F6] text-[#4B5563] hover:text-[#111827] border border-[#E5E7EB] text-xs font-bold flex items-center gap-1.5 transition-colors"
                      title="Duplicar este treino"
                    >
                      <Copy className="w-3.5 h-3.5 text-[#374151]" />
                      <span>Duplicar</span>
                    </button>

                    {workouts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveWorkout(currentWorkout.id)}
                        className="p-2 rounded-xl bg-white hover:bg-rose-50 border border-[#E5E7EB] hover:border-rose-200 text-[#4B5563] hover:text-rose-600 transition-colors"
                        title="Excluir este treino"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Quick Add Bar & Bi-Set creator */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white/60 border border-[#E5E7EB] rounded-2xl p-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#4B5563]">
                      Prescrição no Treino {currentWorkout.letter}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white text-[10px] font-bold text-[#374151] border border-[#E5E7EB]">
                      {currentWorkout.exercises.length} {currentWorkout.exercises.length === 1 ? 'exercício' : 'exercícios'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Quick Group Creator Buttons */}
                    <button
                      type="button"
                      onClick={() => handleCreateGroup('bi_set')}
                      className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#F3F4F6] text-[#4B5563] hover:text-[#111827] border border-[#E5E7EB] text-xs font-bold flex items-center gap-1.5 transition-all"
                      title="Criar Bloco Bi-Set"
                    >
                      <Split className="w-3.5 h-3.5 text-[#374151]" />
                      <span>+ Bi-Set</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCreateGroup('tri_set')}
                      className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#F3F4F6] text-[#4B5563] hover:text-[#111827] border border-[#E5E7EB] text-xs font-bold flex items-center gap-1.5 transition-all"
                      title="Criar Bloco Tri-Set"
                    >
                      <Layers className="w-3.5 h-3.5 text-amber-500" />
                      <span>+ Tri-Set</span>
                    </button>

                    {/* Standard Add Exercise Button */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsBankPanelOpen(true);
                        setIsMobileDrawerOpen(true);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-[#374151] hover:bg-[#1F2937] text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all shadow-md shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Adicionar Exercício</span>
                    </button>
                  </div>
                </div>

                {/* Exercises List for Current Workout */}
                <div className="space-y-3">
                  {currentWorkout.exercises.length === 0 ? (
                    <div className="p-8 sm:p-12 rounded-3xl bg-white border-2 border-dashed border-[#E5E7EB] text-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-white border border-[#E5E7EB] flex items-center justify-center mx-auto text-[#4B5563]">
                        <Dumbbell className="w-6 h-6 opacity-90" />
                      </div>
                      <h4 className="text-sm font-bold text-[#1F2937]">
                        Treino {currentWorkout.letter} está vazio
                      </h4>
                      <p className="text-xs text-[#4B5563] max-w-sm mx-auto">
                        Selecione exercícios no banco ao lado ou clique abaixo para prescrever o primeiro exercício.
                      </p>
                      <div className="flex justify-center gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIsBankPanelOpen(true);
                            setIsMobileDrawerOpen(true);
                          }}
                          className="px-4 py-2 rounded-xl bg-[#374151] hover:bg-[#1F2937] text-white text-xs font-bold inline-flex items-center gap-2 transition-all shadow-md shadow-xs"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Adicionar Exercício</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {groupedStructure.map((block, blockIdx) => {
                        if (block.type === 'group' && block.groupId) {
                          // ==========================================
                          // RENDER GROUPED BLOCK (BI-SET / TRI-SET / CIRCUIT)
                          // ==========================================
                          const isBiSet = block.groupType === 'bi_set';
                          const isTriSet = block.groupType === 'tri_set';
                          const accentColor = isBiSet ? '#374151' : (isTriSet ? '#F59E0B' : '#FB923C');
                          const badgeLabel = block.groupName || (isBiSet ? 'BI-SET' : (isTriSet ? 'TRI-SET' : 'CIRCUITO'));

                          return (
                            <div 
                              key={block.groupId}
                              className="bg-[#F8F9FA] border-2 border-dashed rounded-3xl p-3.5 sm:p-4 space-y-3 relative transition-all"
                              style={{ borderColor: `${accentColor}55` }}
                            >
                              {/* Group Header Controls */}
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#E5E7EB]">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                  <span 
                                    className="px-2.5 py-0.5 rounded-lg text-[10px] font-black tracking-wider uppercase text-white flex items-center gap-1 shadow-sm"
                                    style={{ backgroundColor: accentColor }}
                                  >
                                    <Split className="w-3 h-3" />
                                    <span>{badgeLabel}</span>
                                  </span>

                                  {/* Rounds Stepper Control */}
                                  <div className="flex items-center bg-white border border-[#E5E7EB] rounded-xl p-1 shadow-inner">
                                    <span className="text-[10px] font-bold text-[#4B5563] uppercase px-1.5">Rodadas:</span>
                                    <button
                                      type="button"
                                      disabled={(block.groupRounds || 3) <= 1}
                                      onClick={() => handleUpdateGroupProps(block.groupId!, { groupRounds: Math.max(1, (block.groupRounds || 3) - 1) })}
                                      aria-label="Diminuir rodadas"
                                      className="w-7 h-7 rounded-lg bg-white hover:bg-[#F3F4F6] active:bg-[#374151]/20 disabled:opacity-80 disabled:cursor-not-allowed text-[#1F2937] hover:text-[#1F2937] flex items-center justify-center transition-all border border-[#E5E7EB]/70 shrink-0"
                                    >
                                      <Minus className="w-3.5 h-3.5" />
                                    </button>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      pattern="[0-9]*"
                                      value={block.groupRounds || 3}
                                      onChange={e => {
                                        const val = parseInt(e.target.value.replace(/[^0-9]/g, ''), 10);
                                        if (!isNaN(val)) {
                                          handleUpdateGroupProps(block.groupId!, { groupRounds: Math.max(1, Math.min(20, val)) });
                                        }
                                      }}
                                      onFocus={e => e.target.select()}
                                      className="w-9 bg-transparent text-center font-black font-mono-nums text-[#1F2937] text-sm focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                    />
                                    <button
                                      type="button"
                                      disabled={(block.groupRounds || 3) >= 20}
                                      onClick={() => handleUpdateGroupProps(block.groupId!, { groupRounds: Math.min(20, (block.groupRounds || 3) + 1) })}
                                      aria-label="Aumentar rodadas"
                                      className="w-7 h-7 rounded-lg bg-white hover:bg-[#F3F4F6] active:bg-[#374151]/20 disabled:opacity-80 disabled:cursor-not-allowed text-[#1F2937] hover:text-[#1F2937] flex items-center justify-center transition-all border border-[#E5E7EB]/70 shrink-0"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  </div>

                                  {/* Rest Between Exercises */}
                                  <div className="flex items-center gap-1 bg-white border border-[#E5E7EB] px-2 py-1 rounded-xl text-xs">
                                    <span className="text-[10px] font-bold text-[#4B5563] uppercase">Troca:</span>
                                    <select
                                      value={block.restBetweenExercises ?? 0}
                                      onChange={e => handleUpdateGroupProps(block.groupId!, { restBetweenExercises: parseInt(e.target.value) || 0 })}
                                      className="bg-transparent font-bold text-[#1F2937] text-xs focus:outline-none"
                                    >
                                      <option value="0" className="bg-[#18181B] text-white">0s (direto)</option>
                                      <option value="10" className="bg-[#18181B] text-white">10s</option>
                                      <option value="15" className="bg-[#18181B] text-white">15s</option>
                                      <option value="30" className="bg-[#18181B] text-white">30s</option>
                                    </select>
                                  </div>

                                  {/* Rest After Round */}
                                  <div className="flex items-center bg-white border border-[#E5E7EB] rounded-xl p-1 shadow-inner">
                                    <span className="text-[10px] font-bold text-[#4B5563] uppercase px-1.5">Descanso:</span>
                                    <button
                                      type="button"
                                      disabled={(block.restAfterRound ?? 60) <= 0}
                                      onClick={() => handleUpdateGroupProps(block.groupId!, { restAfterRound: Math.max(0, (block.restAfterRound ?? 60) - 15) })}
                                      className="h-7 px-2 rounded-lg bg-white hover:bg-[#F3F4F6] active:bg-[#374151]/20 disabled:opacity-80 disabled:cursor-not-allowed text-[#1F2937] hover:text-[#1F2937] text-xs font-bold font-mono-nums flex items-center justify-center gap-0.5 transition-all border border-[#E5E7EB]/70 shrink-0"
                                    >
                                      <Minus className="w-3 h-3" />
                                      <span>15s</span>
                                    </button>
                                    <span className="px-2 font-mono-nums font-black text-xs text-[#1F2937] min-w-[38px] text-center">
                                      {block.restAfterRound ?? 60}s
                                    </span>
                                    <button
                                      type="button"
                                      disabled={(block.restAfterRound ?? 60) >= 600}
                                      onClick={() => handleUpdateGroupProps(block.groupId!, { restAfterRound: Math.min(600, (block.restAfterRound ?? 60) + 15) })}
                                      className="h-7 px-2 rounded-lg bg-white hover:bg-[#F3F4F6] active:bg-[#374151]/20 disabled:opacity-80 disabled:cursor-not-allowed text-[#1F2937] hover:text-[#1F2937] text-xs font-bold font-mono-nums flex items-center justify-center gap-0.5 transition-all border border-[#E5E7EB]/70 shrink-0"
                                    >
                                      <Plus className="w-3 h-3" />
                                      <span>15s</span>
                                    </button>
                                  </div>
                                </div>

                                {/* Group Block Actions */}
                                <div className="flex items-center gap-1.5 self-end sm:self-center">
                                  <button
                                    type="button"
                                    onClick={() => handleMoveGroupBlock(block.groupId!, 'up')}
                                    className="p-1.5 rounded-lg bg-white hover:bg-[#F3F4F6] text-[#4B5563] hover:text-[#1F2937] border border-[#E5E7EB]"
                                    title="Mover bloco para cima"
                                  >
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMoveGroupBlock(block.groupId!, 'down')}
                                    className="p-1.5 rounded-lg bg-white hover:bg-[#F3F4F6] text-[#4B5563] hover:text-[#1F2937] border border-[#E5E7EB]"
                                    title="Mover bloco para baixo"
                                  >
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Dissolve Group */}
                                  <button
                                    type="button"
                                    onClick={() => handleDissolveGroup(block.groupId!)}
                                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-[#27272A] text-[#4B5563] hover:text-amber-400 border border-[#E5E7EB] text-[11px] font-bold flex items-center gap-1 transition-colors"
                                    title="Desfazer agrupamento (mantém os exercícios)"
                                  >
                                    <Ungroup className="w-3.5 h-3.5" />
                                    <span>Desfazer</span>
                                  </button>
                                </div>
                              </div>

                              {/* Group Member Exercises */}
                              <div className="space-y-2 pl-2 sm:pl-3 border-l-2" style={{ borderColor: accentColor }}>
                                {block.exercises.map((item, memberIdx) => {
                                  const memberLetter = `${currentWorkout.letter}${memberIdx + 1}`;
                                  return (
                                    <WorkoutExerciseCard
                                      key={item.id}
                                      exercise={item}
                                      badgeIndexLabel={memberLetter}
                                      isInsideGroup={true}
                                      totalExercisesInWorkout={currentWorkout.exercises.length}
                                      student={student}
                                      sessions={sessions}
                                      onUpdateProp={(field, val) => handleUpdateExerciseProp(item.id, field, val)}
                                      onMoveUp={() => handleMoveExercise(item.id, 'up')}
                                      onMoveDown={() => handleMoveExercise(item.id, 'down')}
                                      onRemove={() => handleRemoveExercise(item.id)}
                                      onDuplicate={() => handleDuplicateExercise(item.id)}
                                      onReplace={() => handleInitiateReplace(item)}
                                      onOpenHistory={(exName, hist) => setHistoryModalData({ exerciseName: exName, history: hist })}
                                    />
                                  );
                                })}
                              </div>
                            </div>
                          );
                        } else {
                          // ==========================================
                          // RENDER STANDALONE EXERCISE CARD
                          // ==========================================
                          const item = block.exercises[0];
                          const itemIdx = currentWorkout.exercises.findIndex(e => e.id === item.id);
                          return (
                            <WorkoutExerciseCard
                              key={item.id}
                              exercise={item}
                              badgeIndexLabel={String(itemIdx + 1)}
                              isInsideGroup={false}
                              standaloneIdx={itemIdx}
                              totalExercisesInWorkout={currentWorkout.exercises.length}
                              student={student}
                              sessions={sessions}
                              onUpdateProp={(field, val) => handleUpdateExerciseProp(item.id, field, val)}
                              onMoveUp={() => handleMoveExercise(item.id, 'up')}
                              onMoveDown={() => handleMoveExercise(item.id, 'down')}
                              onRemove={() => handleRemoveExercise(item.id)}
                              onDuplicate={() => handleDuplicateExercise(item.id)}
                              onReplace={() => handleInitiateReplace(item)}
                              onMakeBiSetWithNext={() => handleMakeBiSetWithNext(itemIdx)}
                              onOpenHistory={(exName, hist) => setHistoryModalData({ exerciseName: exName, history: hist })}
                              onDragStart={handleDragStart}
                              onDragOver={handleDragOver}
                              onDragEnd={handleDragEnd}
                              isDragging={draggedExerciseId === item.id}
                            />
                          );
                        }
                      })}
                    </div>
                  )}
                </div>

              </div>
            )}

          </div>

          {/* EXERCISE BANK — contextual side panel */}
          
          {isBankPanelOpen && (
            <div className="hidden lg:flex w-80 xl:w-96 border-l border-[#E5E7EB] shrink-0 h-full overflow-hidden">
              <ExerciseBankPanel
                exercises={exercises}
                student={student}
                sessions={sessions}
                currentWorkoutLetter={currentWorkout?.letter || 'A'}
                onAddExercise={ex => handleAddExerciseToCurrentWorkout(ex)}
                isReplaceMode={Boolean(replaceTargetExercise)}
                replaceTargetName={replaceTargetExercise?.exerciseName}
                onSelectForReplace={handleSelectReplacementFromBank}
                onCancelReplace={() => setReplaceTargetExercise(null)}
              />
            </div>
          )}
          </div>
          </div>
        </div>
        )}

        {/* GUIDED NAVIGATION FOOTER */}
        <div className="p-3 sm:p-4 border-t border-[#E5E7EB] bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="hidden sm:block min-w-0">
            <p className="text-xs font-semibold text-[#1F2937]">
              {activeStep === 1 ? 'Etapa 1 de 3 · Identificação' : activeStep === 2 ? 'Etapa 2 de 3 · Montagem dos treinos' : 'Etapa 3 de 3 · Periodização'}
            </p>
            <p className="text-[10px] text-[#6B7280] mt-0.5">{workouts.length} treinos · {totalExercisesInRoutine} exercícios</p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => activeStep === 1 ? onClose() : setActiveStep((activeStep - 1) as 1 | 2 | 3)}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl border border-[#D1D5DB] text-xs font-bold text-[#4B5563] hover:bg-[#F9FAFB] transition-colors"
            >
              {activeStep === 1 ? 'Cancelar' : 'Voltar'}
            </button>

            {activeStep < 3 ? (
              <button
                type="button"
                onClick={() => {
                  setValidationError(null);
                  if (activeStep === 1 && !title.trim()) {
                    setValidationError('Informe o nome da rotina para continuar.');
                    return;
                  }
                  if (activeStep === 2) {
                    if (workouts.length === 0) {
                      setValidationError('Adicione pelo menos um treino.');
                      return;
                    }
                    if (!workouts.some(workout => workout.exercises.length > 0)) {
                      setValidationError('Adicione pelo menos um exercício antes de continuar.');
                      return;
                    }
                  }
                  setActiveStep((activeStep + 1) as 2 | 3);
                }}
                className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-[#1F2937] hover:bg-[#374151] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                Continuar <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveAll}
                className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-[#1F2937] hover:bg-[#374151] text-white text-xs font-black uppercase tracking-wide transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {isSaving ? 'Salvando...' : 'Salvar rotina e planejamento'}
              </button>
            )}
          </div>
        </div>

      </div>

      {/* ========================================================
          PORTRAIT / MOBILE OVERLAY DRAWER FOR EXERCISE BANK
         ======================================================== */}
      {isMobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-60 bg-black/85 backdrop-blur-sm flex justify-end animate-in fade-in duration-150">
          <div className="w-full max-w-md h-full bg-[#F8F9FA] shadow-2xl border-l border-[#E5E7EB] flex flex-col animate-in slide-in-from-right duration-200">
            <ExerciseBankPanel
              exercises={exercises}
              student={student}
              sessions={sessions}
              currentWorkoutLetter={currentWorkout?.letter || 'A'}
              onAddExercise={ex => handleAddExerciseToCurrentWorkout(ex)}
              isReplaceMode={Boolean(replaceTargetExercise)}
              replaceTargetName={replaceTargetExercise?.exerciseName}
              onSelectForReplace={handleSelectReplacementFromBank}
              onCancelReplace={() => {
                setReplaceTargetExercise(null);
                setIsMobileDrawerOpen(false);
              }}
              onClose={() => setIsMobileDrawerOpen(false)}
              isDrawer={true}
            />
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: STUDENT REAL EXERCISE HISTORY
         ======================================================== */}
      {historyModalData && (
        <StudentExerciseHistoryModal
          exerciseName={historyModalData.exerciseName}
          studentName={student.name}
          history={historyModalData.history}
          onClose={() => setHistoryModalData(null)}
        />
      )}

      {/* ========================================================
          MODAL: REPLACE EXERCISE CONFIRMATION
         ======================================================== */}
      {replaceTargetExercise && candidateReplacementExercise && (
        <ReplaceExerciseModal
          currentExercise={replaceTargetExercise}
          newExercise={candidateReplacementExercise}
          onConfirm={handleConfirmReplacement}
          onCancel={() => {
            setCandidateReplacementExercise(null);
          }}
        />
      )}

      {/* ========================================================
          MODAL: TEMPLATE SELECTOR (APPLY TEMPLATE)
         ======================================================== */}
      {showTemplateSelector && (
        <TemplateSelectorModal
          student={student}
          onClose={() => setShowTemplateSelector(false)}
          onCreateFromScratch={() => setShowTemplateSelector(false)}
          onTemplateApplied={handleTemplateApplied}
        />
      )}

      {/* ========================================================
          MODAL: SAVE ROUTINE AS TEMPLATE
         ======================================================== */}
      {showSaveTemplateModal && (
        <SaveRoutineAsTemplateModal
          routine={currentRoutineForTemplate}
          onClose={() => setShowSaveTemplateModal(false)}
        />
      )}

      {/* Integrated cycle editor: the cycle is staged here and persisted with the routine. */}
      {showIntegratedCycleEditor && (
        <CycleEditorModal
          student={student}
          routines={cycleRoutines}
          existingCycle={cycleDraft || (cycleMode === 'existing' ? selectedCycle : null)}
          onClose={() => setShowIntegratedCycleEditor(false)}
          onSave={async cycle => {
            setCycleDraft(cycle);
            if (cycleMode === 'none') setCycleMode('new');
          }}
        />
      )}

    </div>
  );
};
