import { SEARCH_MIN } from '@env/shared';
import { useCallback, useId, useMemo, useState, type ChangeEvent } from 'react';
import { ApiError } from '../../../lib/api';
import { displayError } from '../../../lib/mutations';
import { useRequestJoin } from './useRequestJoin';
import { useTeamSearch } from './useTeamSearch';

export const useTeamSearchSection = () => {
  const [text, setText] = useState('');
  const search = useTeamSearch(text);
  const request = useRequestJoin();
  const headingId = useId();

  const tooShort = text.trim().length < SEARCH_MIN;
  const limited = search.error instanceof ApiError && search.error.status === 429;
  const searchFailure = useMemo(
    () => (search.error ? displayError(search.error) : null),
    [search.error],
  );
  const requestFailure = useMemo(
    () => (request.error ? displayError(request.error) : null),
    [request.error],
  );

  const changeText = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setText(event.target.value),
    [],
  );
  const { refetch } = search;
  const retry = useCallback(() => void refetch(), [refetch]);
  const { mutate } = request;
  const requesting = request.isPending;
  const requestJoin = useCallback(
    (slug: string) => {
      if (!requesting) mutate(slug);
    },
    [requesting, mutate],
  );

  return {
    headingId,
    text,
    changeText,
    tooShort,
    results: search.data,
    searching: search.pending,
    searched: search.searched,
    failed: search.isError,
    retrying: search.isFetching,
    retry,
    limited,
    searchFailure,
    requesting,
    requestingSlug: request.isPending ? request.variables : undefined,
    requestJoin,
    requestFailure,
  };
};
