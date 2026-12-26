- input: ()
- state: isLoading, error, calibration --> useState
- import: fetch calibrationApi.list(), clearSession(), getAuthErrorMessage()
- output: refresh, isLoading, error, calibrations
- reactUse: useState, useCallback

**INVARIAN**

**DEKOMPOSISI KASAR**

1. request calibration list menggunakan useCallback = loadCalibrationList
	fetch get calibrationsApi.list() --> isi batches
	**catch**
	if 1 **jika 401** --> clearSession()
	if 2 setError(getAuthErrorMessage(error))
	**finally**
	setIsLoading(false)
2. useEffect --> auto request kalibrasi
	1. setIsLoading true
	2. let cancelled = false
	3. jalankan fungsi loadCalibrationList
	4. return 
	

**KASUS GAGAL**

**PASANGAN UJI**