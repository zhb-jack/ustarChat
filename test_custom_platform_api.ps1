param(
  [ValidateSet("platform-info", "chat", "chat-stream")]
  [string]$Case = "platform-info",
  [string]$BaseUrl = "http://localhost:31234",
  [string]$ApiKey = "",
  [string]$UserId = "third_party_user_001",
  [string]$Message = "你好，这是一条来自 App API 集成测试的消息。",
  [int]$TimeoutSec = 60
)

$ErrorActionPreference = "Stop"

function Assert-ApiKey {
  if ([string]::IsNullOrWhiteSpace($ApiKey)) {
    throw "请通过 -ApiKey 传入平台 API Key。"
  }
}

function New-Headers {
  return @{
    "X-Platform-API-Key" = $ApiKey
    "Content-Type"       = "application/json"
  }
}

function Invoke-PlatformInfo {
  Assert-ApiKey
  $uri = "$BaseUrl/api/v1/platforms/info"
  Write-Host "GET $uri"
  $resp = Invoke-RestMethod -Uri $uri -Headers (New-Headers) -Method GET -TimeoutSec $TimeoutSec
  $resp | ConvertTo-Json -Depth 8
}

function Invoke-ChatNonStream {
  Assert-ApiKey
  $uri = "$BaseUrl/api/v1/chat/completions"
  $body = @{
    messages = @(
      @{
        role    = "user"
        content = $Message
      }
    )
    user   = $UserId
    stream = $false
  } | ConvertTo-Json -Depth 8

  Write-Host "POST $uri"
  Write-Host "user=$UserId"
  $resp = Invoke-RestMethod -Uri $uri -Headers (New-Headers) -Method POST -Body $body -TimeoutSec $TimeoutSec
  $resp | ConvertTo-Json -Depth 10
}

function Invoke-ChatStream {
  Assert-ApiKey
  $uri = "$BaseUrl/api/v1/chat/completions"
  $bodyObject = @{
    messages = @(
      @{
        role    = "user"
        content = $Message
      }
    )
    user   = $UserId
    stream = $true
  }

  $body = $bodyObject | ConvertTo-Json -Depth 8 -Compress
  $tmp = [System.IO.Path]::GetTempFileName()
  Set-Content -Path $tmp -Value $body -Encoding UTF8

  try {
    Write-Host "POST(stream) $uri"
    Write-Host "user=$UserId"
    & curl.exe -N `
      -X POST `
      -H "X-Platform-API-Key: $ApiKey" `
      -H "Content-Type: application/json" `
      --data-binary "@$tmp" `
      $uri
  }
  finally {
    Remove-Item -Path $tmp -ErrorAction SilentlyContinue
  }
}

switch ($Case) {
  "platform-info" { Invoke-PlatformInfo }
  "chat"          { Invoke-ChatNonStream }
  "chat-stream"   { Invoke-ChatStream }
}
