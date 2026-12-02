export default {
  "slug": "beiral-caleiros",
  "id": "gutter-service-estimator",
  "version": 1,
  "title": "Gutter Service Estimator v1",
  "unit": "m",
  "fields": {
    "service": {
      "initial": "install",
      "options": [
        "install",
        "clean",
        "repair",
        "drain"
      ]
    },
    "length": {
      "initial": 10,
      "min": 1,
      "max": 300,
      "decimals": 0
    },
    "material": {
      "initial": "pvc",
      "options": [
        "pvc",
        "aluminium",
        "zinc"
      ]
    },
    "floors": {
      "initial": 1,
      "min": 1,
      "max": 8,
      "decimals": 0
    },
    "pipes": {
      "initial": 1,
      "min": 0,
      "max": 30,
      "decimals": 0
    },
    "cleanup": {
      "initial": "no",
      "options": [
        "no",
        "yes"
      ]
    },
    "customer": {
      "initial": "—",
      "maxLength": 200
    }
  },
  "parameters": {
    "pvcRate": {
      "format": "rate",
      "default": "14.00",
      "labels": [
        "PVC (EUR/m)",
        "PVC (EUR/m)"
      ]
    },
    "aluminiumRate": {
      "format": "rate",
      "default": "24.00",
      "labels": [
        "Alumínio (EUR/m)",
        "Aluminium (EUR/m)"
      ]
    },
    "zincRate": {
      "format": "rate",
      "default": "34.00",
      "labels": [
        "Zinco (EUR/m)",
        "Zinc (EUR/m)"
      ]
    },
    "cleanRate": {
      "format": "rate",
      "default": "5.00",
      "labels": [
        "Limpeza (EUR/m)",
        "Cleaning (EUR/m)"
      ]
    },
    "repairRate": {
      "format": "rate",
      "default": "10.00",
      "labels": [
        "Reparação (EUR/m)",
        "Repair (EUR/m)"
      ]
    },
    "drainRate": {
      "format": "rate",
      "default": "12.00",
      "labels": [
        "Drenagem (EUR/m)",
        "Drainage (EUR/m)"
      ]
    },
    "pipeRate": {
      "format": "rate",
      "default": "32.00",
      "labels": [
        "Tubos de queda (EUR/un.)",
        "Downpipes (EUR/un.)"
      ]
    },
    "cleanupRate": {
      "format": "rate",
      "default": "5.00",
      "labels": [
        "Limpeza adicional (EUR/m)",
        "Additional cleanup (EUR/m)"
      ]
    },
    "floorRate": {
      "format": "rate",
      "default": "20.00",
      "labels": [
        "Piso adicional (EUR/un.)",
        "Additional storey (EUR/un.)"
      ]
    },
    "callOutFee": {
      "format": "rate",
      "default": "40.00",
      "labels": [
        "Deslocação (EUR)",
        "Call-out (EUR)"
      ]
    }
  },
  "labels": {
    "service": [
      "Tipo de serviço",
      "Service type"
    ],
    "length": [
      "Comprimento (metros lineares)",
      "Length (linear metres)"
    ],
    "material": [
      "Material",
      "Material"
    ],
    "floors": [
      "Pisos acima do solo",
      "Storeys above ground"
    ],
    "pipes": [
      "Tubos de queda",
      "Downpipes"
    ],
    "cleanup": [
      "Incluir limpeza adicional",
      "Include additional cleaning"
    ],
    "install": [
      "Caleiros novos",
      "New gutters"
    ],
    "clean": [
      "Limpeza de caleiros",
      "Gutter cleaning"
    ],
    "repair": [
      "Reparação de fugas",
      "Leak repairs"
    ],
    "drain": [
      "Algerozes e tubos de queda",
      "Roof channels and downpipes"
    ],
    "pvc": [
      "PVC",
      "PVC"
    ],
    "aluminium": [
      "Alumínio",
      "Aluminium"
    ],
    "zinc": [
      "Zinco",
      "Zinc"
    ],
    "no": [
      "Não",
      "No"
    ],
    "yes": [
      "Sim",
      "Yes"
    ],
    "action": [
      "Calcular total com IVA",
      "Calculate total including VAT"
    ]
  }
};
