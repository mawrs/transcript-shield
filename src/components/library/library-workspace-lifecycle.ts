import type { User } from "@/lib/local-user";
import {
  deleteStudy,
  getProject,
  moveTranscript,
} from "@/lib/transcript/project-store";
import { UNSORTED_PROJECT_ID } from "@/lib/transcript/project-models";
import { clearCleaningSession } from "@/lib/transcript/session-store";

type MoveInput = {
  accountId: string;
  transcriptId: string;
  destinationProjectId: string;
  user: User;
};

type DeleteStudyInput = {
  accountId: string;
  studyId: string;
  moveToHomeTranscriptIds: string[];
  user: User;
};

export async function moveLibraryTranscript({
  accountId,
  transcriptId,
  destinationProjectId,
  user,
}: MoveInput): Promise<void> {
  const destination =
    destinationProjectId === UNSORTED_PROJECT_ID
      ? ({ kind: "home" } as const)
      : await getProject(accountId, destinationProjectId).then((study) => {
          if (!study) throw new Error("The destination Study does not exist.");
          return {
            kind: "study" as const,
            studyId: study.id,
            studyTitle: study.title,
          };
        });
  await moveTranscript(accountId, transcriptId, destination, {
    type: "user",
    id: user.id,
    name: user.email ?? undefined,
  });
}

export async function deleteLibraryTranscript(
  accountId: string,
  transcriptId: string,
): Promise<void> {
  await clearCleaningSession(accountId, transcriptId);
}

export async function deleteLibraryStudy({
  accountId,
  studyId,
  moveToHomeTranscriptIds,
  user,
}: DeleteStudyInput): Promise<void> {
  await deleteStudy(accountId, studyId, {
    moveTranscriptIds: moveToHomeTranscriptIds,
    actor: {
      type: "user",
      id: user.id,
      name: user.email ?? undefined,
    },
  });
}
