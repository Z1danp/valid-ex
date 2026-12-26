- input: ()
- state: isLoading, error, calibration --> useState
- import: fetch calibrationApi.list(), clearSession(), getAuthErrorMessage()
- output: refresh, isLoading, error, calibrations
- reactUse: useState, useCallback


**KONTRAK** 
request
```json
{
  "title": "Pengujian ICP-MS Batch Biskuit Gandum",
  "instrument": "ICP-MS",
  "inputMode": "in_vial_concentration",
  "units": {
    "solutionConcUnit": "ppb",
    "solidResultUnit": "mg/kg",
    "weightUnit": "g",
    "volumeUnit": "mL",
    "signalUnit": "cps"
  },
  "qcProfileId": "3f8a1c2e-9b7d-4bad-9bdd-2b0d7b3dcb6d",
  "analytes": [
    "Al",
    "Pb",
    "Cd",
    "As",
    "Hg"
  ],
  "standards": [
    {
      "standardName": "Std 1",
      "readings": {
        "Al": {
          "nominalConc": 10,
          "signal": 1500
        },
        "Pb": {
          "nominalConc": 1,
          "signal": 240
        },
        "Cd": {
          "nominalConc": 0.5,
          "signal": 95
        }
      }
    },
    {
      "standardName": "Std 1",
      "readings": {
        "Al": {
          "nominalConc": 10,
          "signal": 1500
        },
        "Pb": {
          "nominalConc": 1,
          "signal": 240
        },
        "Cd": {
          "nominalConc": 0.5,
          "signal": 95
        }
      }
    },
    {
      "standardName": "Std 1",
      "readings": {
        "Al": {
          "nominalConc": 10,
          "signal": 1500
        },
        "Pb": {
          "nominalConc": 1,
          "signal": 240
        },
        "Cd": {
          "nominalConc": 0.5,
          "signal": 95
        }
      }
    },
    {
      "standardName": "Std 1",
      "readings": {
        "Al": {
          "nominalConc": 10,
          "signal": 1500
        },
        "Pb": {
          "nominalConc": 1,
          "signal": 240
        },
        "Cd": {
          "nominalConc": 0.5,
          "signal": 95
        }
      }
    }
  ],
  "samples": [
    {
      "sampleId": "1111 (1)",
      "labSampleId": "291843",
      "sampleType": "sample",
      "parentSampleId": "1111 (1)",
      "spikeAdded": {
        "Al": 20,
        "Pb": 2
      },
      "expectedConc": {
        "Al": 5,
        "Pb": 1
      },
      "weight": 0.2014,
      "volume": 50,
      "df": 1,
      "readings": {
        "Al": 38.52,
        "Pb": 1.16,
        "Cd": 0.031
      }
    }
  ]
}
```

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