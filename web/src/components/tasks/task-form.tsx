"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { completeTask, saveTask } from "@/app/task-actions";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button, buttonStyle } from "@/components/ui/button";
import { ChoiceField } from "@/components/ui/choice-field";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Member, Task, TaskType } from "@/lib/api";
import type { FieldErrors } from "@/lib/form-state";
import { isOpen } from "@/lib/tasks";
import { MissingTask, usePlaceName } from "./parts";
import { useShowPlace } from "./task-sheet";
import { isCare, targetOf, typesFor } from "./task-types";
import { WorkFields } from "./work-fields";

export function EditTask(props: { task: Task | null; members: Member[] }) {
  const { task, members } = props;
  return task && isOpen(task) ? (
    <TaskForm
      key={task.id}
      task={task}
      members={members}
      day={task.scheduledDate}
    />
  ) : (
    <MissingTask />
  );
}

type TaskFormProps = {
  task?: Task;
  members: Member[];
  day: string;
  /** From the page that opened the form. */
  start?: {
    target?: string;
    type?: string;
    title?: string;
    animal?: Task["animals"][number];
  };
};

export function TaskForm({ task, members, day, start }: TaskFormProps) {
  const t = useTranslations("TaskForm");
  const tTasks = useTranslations("Tasks");
  const { parcels, herds, user } = useFarmMap();
  const vaccines = useId();
  const { state, isPending, fieldErrors, formProps } = useForm(saveTask);
  const fields = parcels.filter(({ isArchived }) => !isArchived);
  const targets = [
    ...fields.map(({ id }) => `parcel:${id}`),
    ...herds.map(({ id }) => `herd:${id}`),
  ];
  const asked = task ? targetOf(task) : start?.target;
  const [target, setTarget] = useState(
    targets.find((target) => target === asked) ??
      (targets.length === 1 ? targets[0] : ""),
  );
  const [chosenType, setType] = useState(task?.type ?? start?.type ?? "");
  const [title, setTitle] = useState(task?.title ?? start?.title ?? null);
  const [place, id] = target.split(":");
  const isHerd = place === "herd";
  const herd = herds.find((herd) => isHerd && herd.id === id);
  // A parcel is not fed: its types are offered again when the place changes.
  const types = typesFor(isHerd);
  const type: TaskType | "" = types.find((type) => type === chosenType) ?? "";
  const [when, setWhen] = useState<"PLANNED" | "DONE">("PLANNED");
  // Many cares are written down once given, without having been planned.
  const canBeDone = !task && isCare(type);
  const isDone = canBeDone && when === "DONE";
  const exit = task ? `/interventions/${task.id}` : "/interventions";
  useShowPlace({
    parcelId: isHerd ? null : (id ?? null),
    herdId: isHerd ? id : null,
  });

  if (targets.length === 0) {
    return (
      <div className="animate-rise space-y-4 px-5">
        <RotationHeader
          title={t("title")}
          subtitle={t("nowhere")}
          exit={exit}
          exitLabel={t("cancel")}
        />
        <Link href="/" className={buttonStyle("primary")}>
          {t("openMap")}
        </Link>
      </div>
    );
  }
  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t(task ? "editTitle" : "title")}
        subtitle={t("subtitle")}
        exit={exit}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        {task && <input type="hidden" name="id" value={task.id} />}
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            isNarrow
            label={t("where")}
            name="target"
            required
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            error={
              (fieldErrors.target ?? fieldErrors.parcelId) &&
              t("errors.required")
            }
          >
            <option value="" disabled>
              {t("choose")}
            </option>
            {fields.length > 0 && (
              <optgroup label={t("parcels")}>
                {fields.map(({ id, name }) => (
                  <option key={id} value={`parcel:${id}`}>
                    {name}
                  </option>
                ))}
              </optgroup>
            )}
            {herds.length > 0 && (
              <optgroup label={t("herds")}>
                {herds.map(({ id, name }) => (
                  <option key={id} value={`herd:${id}`}>
                    {name}
                  </option>
                ))}
              </optgroup>
            )}
          </SelectField>
          <SelectField
            isNarrow
            label={t("type")}
            name="type"
            required
            value={type}
            onChange={(event) => setType(event.target.value)}
            error={fieldErrors.type && t("errors.required")}
          >
            <option value="" disabled>
              {t("choose")}
            </option>
            {types.map((type) => (
              <option key={type} value={type}>
                {tTasks(`types.${type}`)}
              </option>
            ))}
          </SelectField>
        </div>
        {canBeDone && (
          <div
            onChange={({ target }) => {
              const { name, value } = target as HTMLInputElement;
              if (name === "when") setWhen(value as "PLANNED" | "DONE");
            }}
          >
            <ChoiceField
              label={t("when")}
              name="when"
              options={[
                ["PLANNED", t("toDo")],
                ["DONE", t("alreadyDone")],
              ]}
              defaultValue={when}
            />
          </div>
        )}
        <Field
          label={t("name")}
          name="title"
          list={type === "VACCINATION" && herd ? vaccines : undefined}
          autoComplete="off"
          required
          minLength={2}
          maxLength={80}
          // The type is a good title until the person writes a better one.
          value={title ?? (type && tTasks(`types.${type}`))}
          onChange={(event) => setTitle(event.target.value)}
          error={fieldErrors.title && t("errors.name")}
        />
        {type === "VACCINATION" && herd && (
          // Only suggestions: any other title is accepted.
          <datalist id={vaccines}>
            {t(`vaccines.${herd.species}`)
              .split(", ")
              .map((disease) => (
                <option key={disease} value={t("vaccineTitle", { disease })} />
              ))}
          </datalist>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field
            key={when}
            label={t(isDone ? "completedOn" : "date")}
            name={isDone ? "completedOn" : "scheduledDate"}
            type="date"
            required
            min="1950-01-01"
            max={isDone ? day : undefined}
            defaultValue={day}
            error={
              (fieldErrors.scheduledDate ?? fieldErrors.completedOn) &&
              t("errors.date")
            }
          />
          <SelectField
            isNarrow
            label={t("assignee")}
            name="assignedToId"
            required
            defaultValue={task?.assignedTo.id ?? user.id}
            error={fieldErrors.assignedToId && t("errors.required")}
          >
            {members.map(({ id, fullName }) => (
              <option key={id} value={id}>
                {fullName}
              </option>
            ))}
          </SelectField>
        </div>
        {type && (
          <WorkFields
            type={type}
            parcel={fields.find((parcel) => !isHerd && parcel.id === id)}
            herd={herd}
            task={task}
            animals={start?.animal && [start.animal]}
            isDone={isDone}
            fieldErrors={fieldErrors}
          />
        )}
        {isDone && <NextField day={day} fieldErrors={fieldErrors} />}
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : task || isDone ? "save" : "create")}
        </Button>
      </form>
    </div>
  );
}

export function FinishTask(props: { task: Task | null; today: string }) {
  const { task, today } = props;
  return task && isOpen(task) ? (
    <FinishForm key={task.id} task={task} today={today} />
  ) : (
    <MissingTask />
  );
}

/** When to do it again: Ardi plans it at once. */
function NextField(props: { day: string; fieldErrors: FieldErrors }) {
  const t = useTranslations("TaskForm");
  return (
    <Field
      label={t("nextOn")}
      name="nextOn"
      type="date"
      min={props.day}
      hint={t("nextOnHint")}
      error={props.fieldErrors.nextOn && t("errors.nextOn")}
    />
  );
}

/** Starts from the plan: only what changed has to be written. */
function FinishForm({ task, today }: { task: Task; today: string }) {
  const t = useTranslations("TaskForm");
  const placeName = usePlaceName();
  const { parcels, herds } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(completeTask);
  useShowPlace(task);
  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("finishTitle")}
        subtitle={[task.title, placeName(task)].filter(Boolean).join(" · ")}
        exit={`/interventions/${task.id}`}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        <input type="hidden" name="id" value={task.id} />
        <Field
          label={t("completedOn")}
          name="completedOn"
          type="date"
          required
          min="1950-01-01"
          max={today}
          defaultValue={today}
          error={fieldErrors.completedOn && t("errors.date")}
        />
        <WorkFields
          isDone
          type={task.type}
          parcel={parcels.find(({ id }) => id === task.parcelId)}
          herd={herds.find(({ id }) => id === task.herdId)}
          task={task}
          fieldErrors={fieldErrors}
        />
        {isCare(task.type) && (
          <NextField day={today} fieldErrors={fieldErrors} />
        )}
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : "finish")}
        </Button>
      </form>
    </div>
  );
}
