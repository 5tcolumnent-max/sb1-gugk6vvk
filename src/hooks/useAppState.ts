import { useState, useEffect } from 'react';

function useAppState(initialState) {
    const [state, setState] = useState(initialState);

    useEffect(() => {
        // Add logic for side effects if necessary
    }, [state]);

    const updateState = (newState) => {
        setState(prevState => ({ ...prevState, ...newState }));
    };

    return [state, updateState];
}

export default useAppState;