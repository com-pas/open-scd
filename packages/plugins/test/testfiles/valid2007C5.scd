<?xml version="1.0" encoding="UTF-8"?>
<SCL xmlns="http://www.iec.ch/61850/2003/SCL" version="2007" revision="C" release="5">
  <Header id="Example" uuid="123e4567-e89b-42d3-a456-426614174000"/>
  <Substation name="Substation1" uuid="223e4567-e89b-42d3-a456-426614174001">
    <Labels>
      <Label id="displayName" lang="en">Example substation</Label>
    </Labels>
    <VoltageLevel name="VoltageLevel1">
      <Voltage unit="V" multiplier="k">110</Voltage>
      <Bay name="Bay1">
        <ConductingEquipment name="Breaker1" type="CBR"/>
      </Bay>
    </VoltageLevel>
  </Substation>
</SCL>
